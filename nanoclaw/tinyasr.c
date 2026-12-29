#include <stdio.h>
#include "tinyasr.h"

int main(int argc, char **argv) {
    if (argc != 4) {
        fputs("Usage: transcribe model.tzf vad.onnx language < audio.f32\n", stderr);
        return 2;
    }

    char error[512] = {0};
    tinyasr_models *model = tinyasr_load_file(argv[1], argv[2], error, sizeof(error));
    if (!model) {
        fprintf(stderr, "%s\n", error);
        return 1;
    }

    tinyasr_file *transcription = tinyasr_file_new(model, argv[3], 0, error, sizeof(error));
    if (!transcription) {
        fprintf(stderr, "%s\n", error);
        tinyasr_free(model);
        return 1;
    }

    float pcm[16000];
    const char *result;
    size_t count;
    while ((count = fread(pcm, sizeof(*pcm), 16000, stdin)) > 0) {
        tinyasr_file_push(transcription, pcm, count);
        while ((result = tinyasr_file_next(transcription)) != NULL) puts(result);
    }
    tinyasr_file_finish(transcription);
    while ((result = tinyasr_file_next(transcription)) != NULL) puts(result);
    tinyasr_file_free(transcription);
    tinyasr_free(model);

    return ferror(stdin) || fflush(stdout) == EOF ? 1 : 0;
}
