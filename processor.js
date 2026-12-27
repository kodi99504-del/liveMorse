import { Decoder } from "./decoder.js?v=3";
class Receiver extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    this.port.onmessage = (e) => this.reset(e.data);
    this.reset(processorOptions);
  }
  reset(options) {
    this.decoder = new Decoder(sampleRate, options, (data) =>
      this.port.postMessage(data),
    );
  }
  process(inputs) {
    if (inputs[0]?.[0]) this.decoder.push(inputs[0][0]);
    return true;
  }
}
registerProcessor("receiver", Receiver);
