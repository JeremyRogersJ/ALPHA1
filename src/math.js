import MersenneTwister from "mersennetwister";

const MT_ = new MersenneTwister(1);

function saturate(v) {
  return Math.min(1, Math.max(0, v));
}

function inverseLerp(a, b, v) {
  return saturate((v - a) / (b - a));
}

function remap(a, b, c, d, v) {
  return c + (d - c) * inverseLerp(a, b, v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function random() {
  return MT_.random();
}



export {
  random, lerp, remap, clamp, saturate, inverseLerp
};