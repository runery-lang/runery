// Load the vocabulary while the main thread builds and checks the design.
import { parentPort, workerData } from 'node:worker_threads'
import { encode } from 'gpt-tokenizer/encoding/o200k_base'
parentPort.postMessage(encode(workerData).length)
