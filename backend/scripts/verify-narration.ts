import { speak, prompt } from "../src/routes/narrate.js";
import { bridge } from "../src/routes/study-sync.js";
import assert from "node:assert/strict";
async function run() {
  assert(bridge.safeParse([0, 12, 59]).success);
  for (const v of [[60], [-1], [2, 2], ["a"]])
    assert(!bridge.safeParse(v).success);
  for (const language of ["en", "fr"] as const)
    for (const alternate of [false, true]) {
      const input = prompt.parse({
        language,
        alternate,
        track: language === "en" ? "interview" : "french",
        text:
          language === "en"
            ? "Why did you choose this programme?"
            : "Bonjour, comment allez-vous aujourd’hui ?",
      });
      assert(!prompt.safeParse({ ...input, text: "x".repeat(601) }).success);
      if (process.env.TEST_POLLY === "yes") {
        const data = await speak(input);
        assert(data.length > 2000);
        console.log(language, alternate, "MP3", data.length);
      }
    }
}
void run();
