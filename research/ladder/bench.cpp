// Persistent test bench: loads one GGUF through mmap and answers commands on stdin.
// The driver rewrites the mapped file in place to change the mask, so no reload is needed.
//   eval i j k ...     teacher-forced check of prompt i against its reference tokens
//   gen N i j k ...    free greedy generation, at most N tokens
//   tok <text>         tokenize with special tokens parsed
#include "llama.h"
#include "ggml-backend.h"
#include "nlohmann/json.hpp"
#include <algorithm>
#include <fstream>
#include <iostream>
#include <sstream>
#include <vector>
using json = nlohmann::json;

struct Prompt { std::vector<llama_token> input, ref; };

int main(int argc, char **argv) {
    if (argc != 5) return 2; // backend dir, gguf, prompts.json, threads
    llama_log_set([](ggml_log_level l, const char *t, void *) { if (l >= GGML_LOG_LEVEL_ERROR) fputs(t, stderr); }, nullptr);
    ggml_backend_load_all_from_path(argv[1]); llama_backend_init();
    auto mp = llama_model_default_params(); mp.n_gpu_layers = 0; mp.load_mode = LLAMA_LOAD_MODE_MMAP; mp.use_extra_bufts = false;
    auto *model = llama_model_load_from_file(argv[2], mp); if (!model) return 3;
    auto *vocab = llama_model_get_vocab(model); const int nv = llama_vocab_n_tokens(vocab);
    const int NB = 64;
    auto cp = llama_context_default_params(); cp.n_ctx = 1024; cp.n_batch = cp.n_ubatch = NB;
    cp.no_perf = true;
    cp.n_threads = cp.n_threads_batch = atoi(argv[4]);
    auto *ctx = llama_init_from_model(model, cp); if (!ctx) return 4;
    auto mem = llama_get_memory(ctx);

    auto tokenize = [&](const std::string &s) {
        std::vector<llama_token> t(s.size() + 8);
        int n = llama_tokenize(vocab, s.data(), s.size(), t.data(), t.size(), false, true);
        t.resize(std::max(n, 0)); return t;
    };
    auto piece = [&](llama_token id) {
        char buf[256]; int n = llama_token_to_piece(vocab, id, buf, sizeof buf, 0, true);
        return std::string(buf, std::max(n, 0));
    };
    std::vector<Prompt> prompts;
    for (auto &p : json::parse(std::ifstream(argv[3]))) {
        Prompt q;
        if (p.contains("input")) q.input = p["input"].get<std::vector<llama_token>>();
        else q.input = tokenize(p["text"].get<std::string>());
        if (p.contains("ref")) q.ref = p["ref"].get<std::vector<llama_token>>();
        prompts.push_back(q);
    }
    size_t prefix = prompts.empty() ? 0 : prompts[0].input.size();
    for (auto &p : prompts) {
        size_t k = 0; while (k < prefix && k < p.input.size() && p.input[k] == prompts[0].input[k]) k++;
        prefix = k;
    }
    if (prefix) for (auto &p : prompts) prefix = std::min(prefix, p.input.size() - 1);
    llama_batch batch = llama_batch_init(NB, 0, 1);
    auto push = [&](llama_token t, int pos, int seq, bool out) {
        int i = batch.n_tokens++; batch.token[i] = t; batch.pos[i] = pos; batch.n_seq_id[i] = 1; batch.seq_id[i][0] = seq; batch.logits[i] = out;
    };
    auto best = [&](const float *l, llama_token want, float &margin) {
        int arg = 0; float second = -1e30f;
        for (int i = 1; i < nv; i++) if (l[i] > l[arg]) arg = i;
        if (want >= 0) { for (int i = 0; i < nv; i++) if (i != want && l[i] > second) second = l[i]; margin = l[want] - second; }
        return arg;
    };
    auto feed = [&](const std::vector<llama_token> &t) {
        for (size_t at = 0; at < t.size();) {
            batch.n_tokens = 0;
            for (int i = 0; i < NB && at < t.size(); i++, at++) push(t[at], at, 0, at + 1 == t.size());
            if (llama_decode(ctx, batch)) exit(5);
        }
    };
    std::cout << json{{"ready", prompts.size()}, {"prefix", prefix}, {"vocab", nv}}.dump() << std::endl;

    std::string line;
    while (std::getline(std::cin, line)) {
        std::istringstream in(line); std::string cmd; in >> cmd; json out = json::array();
        if (cmd == "tok") { std::string rest; std::getline(in, rest); out = tokenize(json::parse(rest).get<std::string>()); }
        else if (cmd == "eval") {
            // Same protocol as the site: one sequence, prompt in chunks of 64, then one token at a time.
            int all; in >> all;
            for (int id; in >> id;) {
                auto &p = prompts[id]; llama_memory_clear(mem, true); feed(p.input);
                json got = json::array(), margins = json::array(); int matched = 0; int pos = p.input.size();
                for (size_t i = 0; i < p.ref.size(); i++) {
                    float m = 0; int arg = best(llama_get_logits_ith(ctx, batch.n_tokens - 1), p.ref[i], m);
                    got.push_back(arg); margins.push_back(m);
                    if (arg == p.ref[i] && matched == (int)i) matched++; else if (!all) break;
                    if (i + 1 == p.ref.size()) break;
                    batch.n_tokens = 0; push(p.ref[i], pos++, 0, true);
                    if (llama_decode(ctx, batch)) return 5;
                }
                out.push_back({{"i", id}, {"n", matched}, {"exact", matched == (int)p.ref.size()}, {"got", got}, {"margin", margins}});
            }
        }
        else if (cmd == "split") {
            int id; in >> id; auto &p = prompts[id]; llama_memory_clear(mem, true); size_t at = 0; std::vector<int> sizes; for (int n; in >> n;) sizes.push_back(n);
            for (size_t c = 0; at < p.input.size(); c++) {
                size_t n = c < sizes.size() ? sizes[c] : p.input.size() - at; n = std::min(n, p.input.size() - at); batch.n_tokens = 0;
                for (size_t i = 0; i < n; i++, at++) push(p.input[at], at, 0, at + 1 == p.input.size());
                if (llama_decode(ctx, batch)) return 5;
            }
            float m; int arg = best(llama_get_logits_ith(ctx, batch.n_tokens - 1), p.ref[0], m); out = {arg, m};
        }
        else if (cmd == "gen") {
            int limit; in >> limit;
            for (int id; in >> id;) {
                auto &p = prompts[id]; llama_memory_clear(mem, true); feed(p.input);
                json got = json::array(); std::string text; bool stop = false; int pos = p.input.size();
                for (int n = 0; n < limit; n++) {
                    float m; int arg = best(llama_get_logits_ith(ctx, batch.n_tokens - 1), -1, m); got.push_back(arg);
                    if (llama_vocab_is_eog(vocab, arg)) { stop = true; break; }
                    text += piece(arg); batch.n_tokens = 0; push(arg, pos++, 0, true);
                    if (llama_decode(ctx, batch)) return 5;
                }
                out.push_back({{"i", id}, {"ids", got}, {"text", text}, {"stop", stop}});
            }
        }
        std::cout << out.dump(-1, ' ', false, json::error_handler_t::replace) << std::endl;
    }
    return 0;
}
