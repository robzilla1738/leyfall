// The wire between players. Meaning lives in packages/net; this carries words. Filled in with multiplayer.
function room({deliver}) {
  return {state:() => 0, send() {}, join() {}, leave() {}, link:a => location.href.split('?')[0] + '?room=' + a}
}
