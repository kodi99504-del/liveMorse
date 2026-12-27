import { Decoder, sequence } from "./decoder.js";
for (const message of ["HELLO WORLD 123? SOS", "TEST 73", "CQ DE A/B."]) {
  for (const speed of [5, 8, 12, 15, 18, 23, 30, 40, 50, 60]) {
    for (const hz of [300, 735, 3000]) {
      const rate = 44100;
      let result = "",
        seed = 23;

      const decoder = new Decoder(
        rate,
        { gain: 1, floor: -52, letter: 2, word: 5 },
        (d) => (result += d.text || ""),
      );
      let t = 0,
        index = 0;
      function random() {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647 - 0.5;
      }
      for (const u of [...sequence(message), -10]) {
        t += ((Math.abs(u) * 1.2 * rate) / speed) * (1 + 0.1 * random());
        const samples = new Float32Array(Math.round(t) - index);
        for (let i = 0; i < samples.length; i++, index++)
          samples[i] =
            random() * 0.025 +
            (u > 0 ? 0.14 * Math.sin((2 * Math.PI * index * hz) / rate) : 0);
        decoder.push(samples);
      }
      if (result.trim() !== message) {
        console.log(speed, hz, result);
        process.exitCode = 1;
      }
    }
  }
}
