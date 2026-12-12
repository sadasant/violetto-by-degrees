// Lab worker: one row of teacher-forced probabilities per mask. "score" reuses
// the common prompt prefix within a row; "cold" starts every prompt from zero.
#include "llama.h"
#include "ggml-backend.h"
#include "nlohmann/json.hpp"
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <vector>
using json = nlohmann::json;

struct Prompt {
    std::vector<llama_token> input, ref;
};

int main(int argc, char **argv) {
    if (argc != 5) return 2; // backend dir, mapped GGUF, prompts.json, threads
    llama_log_set([](ggml_log_level level, const char *text, void *) {
        if (level >= GGML_LOG_LEVEL_ERROR) fputs(text, stderr);
    }, nullptr);
    ggml_backend_load_all_from_path(argv[1]);
    llama_backend_init();
    auto mp = llama_model_default_params();
    mp.n_gpu_layers = 0;
    mp.load_mode = LLAMA_LOAD_MODE_MMAP;
    mp.use_extra_bufts = false; // Lab changes the mapped weights between commands.
    auto *model = llama_model_load_from_file(argv[2], mp);
    if (!model) return 3;
    const int nv = llama_vocab_n_tokens(llama_model_get_vocab(model));
    constexpr int capacity = 128;
    auto cp = llama_context_default_params();
    cp.n_ctx = 512;
    cp.n_batch = cp.n_ubatch = capacity;
    cp.n_threads = cp.n_threads_batch = std::atoi(argv[4]);
    auto *ctx = llama_init_from_model(model, cp);
    if (!ctx) return 4;
    auto mem = llama_get_memory(ctx);

    std::vector<Prompt> prompts;
    size_t shared = capacity;
    for (const auto &p : json::parse(std::ifstream(argv[3]))) {
        Prompt q{p.at("input"), p.at("ref")};
        if (q.input.empty() || q.ref.empty() || q.input.size() + q.ref.size() - 1 > capacity) return 5;
        for (auto token : q.ref) if (token < 0 || token >= nv) return 5;
        // The last prompt token must be decoded even if the entire prompt is shared.
        shared = std::min(shared, q.input.size() - 1);
        if (!prompts.empty()) {
            size_t k = 0;
            while (k < shared && q.input[k] == prompts.front().input[k]) ++k;
            shared = k;
        }
        prompts.push_back(std::move(q));
    }
    auto batch = llama_batch_init(capacity, 0, 1);
    std::cout << json{{"ready", prompts.size()}, {"prefix", shared}, {"vocab", nv}} << std::endl;
    std::string cmd;
    while (std::getline(std::cin, cmd)) {
        if (cmd != "score" && cmd != "cold") return 6;
        json out = json::array();
        size_t prefix = 0; // Never carry a cache across a weight change.
        for (const auto &p : prompts) {
            if (!prefix) llama_memory_clear(mem, true);
            else if (!llama_memory_seq_rm(mem, 0, prefix, -1)) return 7;

            // The last prompt token predicts ref[0]. Feed each correct digit to
            // predict the next token, up to (but not feeding) the delimiter.
            const size_t first = p.input.size() - 1;
            batch.n_tokens = 0;
            for (size_t j = prefix; j < first + p.ref.size(); ++j) {
                int i = batch.n_tokens++;
                batch.token[i] = j <= first ? p.input[j] : p.ref[j - first - 1];
                batch.pos[i] = j;
                batch.n_seq_id[i] = 1;
                batch.seq_id[i][0] = 0;
                batch.logits[i] = j >= first;
            }
            if (llama_decode(ctx, batch)) return 8;
            double mass = 1;
            for (size_t k = 0; k < p.ref.size(); ++k) {
                const float *logits = llama_get_logits_ith(ctx, first - prefix + k);
                if (!logits) return 9;
                const double peak = *std::max_element(logits, logits + nv);
                double sum = 0;
                for (int j = 0; j < nv; ++j) sum += std::exp(logits[j] - peak);
                mass *= std::exp(logits[p.ref[k]] - peak) / sum;
            }
            out.push_back(mass);
            if (cmd == "score") prefix = shared;
        }
        std::cout << out << std::endl;
    }
    llama_batch_free(batch);
    llama_free(ctx);
    llama_model_free(model);
    llama_backend_free();
}
