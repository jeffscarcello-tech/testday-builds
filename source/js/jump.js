/* Jump height from time in the air: up and down take the same time, so h = g t² / 8. */
const Jump = (() => {
  const G = 9.81;
  const height = seconds => G * seconds * seconds / 8;                      // metres
  /* likely error in height when each of take-off and landing can be one frame out */
  const heightErr = (seconds, fps) => height(seconds + 1 / fps) - height(seconds);
  return { height, heightErr };
})();
