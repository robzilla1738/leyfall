// Sound: `speaker.wasm` runs inside an AudioWorklet and makes every sound; this only passes messages along.
async function sound(bundle) {
  if (!bundle.speaker || bundle.harness) return null
  return null
}
