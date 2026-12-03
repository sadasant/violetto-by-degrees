// Measure the input position predicting each recorded output token, on this exact slice.
// Each pixel is round(255 * sqrt(group energy / total layer energy)). Zero layers stay flat.
#include "llama.h"
#include "ggml-backend.h"
#include "nlohmann/json.hpp"
#include <array>
#include <cmath>
#include <fstream>
#include <vector>

struct Meter {
    std::array<int32_t, 48*3328> group;
    std::array<unsigned char, 48*26> frame{};
    int layers = 0;
};

static bool measure(ggml_tensor *t, bool ask, void *opaque) {
    std::string name=t->name;
    if (!name.starts_with("ffn_swiglu-")) return false;
    if (ask) return true;
    auto &m=*static_cast<Meter*>(opaque);
    int l=std::stoi(name.substr(11));
    if (l<0 || l>=48 || t->ne[0]!=3328 || !ggml_is_contiguous(t) || t->type!=GGML_TYPE_F32) std::abort();
    std::array<float,3328> row;
    ggml_backend_tensor_get(t,row.data(),ggml_nbytes(t)-sizeof(row),sizeof(row));
    double total=0; std::array<double,26> e{};
    for (int i=0;i<3328;i++) {
        double sq=double(row[i])*row[i]; total+=sq; e.at(m.group[3328*l+i])+=sq;
    }
    for(int j=0;j<26;j++) m.frame[26*l+j]=total ? std::lround(255*std::sqrt(e[j]/total)) : 0;
    m.layers++;
    return true;
}

int main(int argc,char **argv) {
    if(argc!=6) return 2; // backend directory, slice GGUF, cohort table, trajectory JSON, output
    Meter m; if(!std::ifstream(argv[3],std::ios::binary).read((char*)m.group.data(),sizeof(m.group))) return 2;
    auto trace=nlohmann::json::parse(std::ifstream(argv[4]));
    std::vector<llama_token> prompt=trace.at("input"), output=trace.at("ids");
    ggml_backend_load_all_from_path(argv[1]); llama_backend_init();
    auto mp=llama_model_default_params(); mp.n_gpu_layers=0;
    auto *model=llama_model_load_from_file(argv[2],mp); if(!model) return 3;
    auto cp=llama_context_default_params(); cp.n_ctx=1024; cp.n_batch=cp.n_ubatch=64;
    cp.n_threads=cp.n_threads_batch=1; cp.cb_eval=measure; cp.cb_eval_user_data=&m;
    auto *ctx=llama_init_from_model(model,cp); if(!ctx) return 4;
    std::ofstream f(argv[5],std::ios::binary);
    for(size_t i=0;i<prompt.size();i+=64){
        auto b=llama_batch_get_one(prompt.data()+i,std::min<size_t>(64,prompt.size()-i));
        m.layers=0; if(llama_decode(ctx,b) || m.layers!=48) return 5;
    }
    for(auto id:output){
        f.write((char*)m.frame.data(),m.frame.size());
        if(llama_vocab_is_eog(llama_model_get_vocab(model),id)) break;
        auto b=llama_batch_get_one(&id,1); m.layers=0;
        if(llama_decode(ctx,b) || m.layers!=48) return 5;
    }
    llama_free(ctx); llama_model_free(model); llama_backend_free(); return !f.good();
}
