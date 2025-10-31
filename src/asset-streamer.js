import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

class AssetStreamer {
  #gltfLoader_ = null;

  constructor(renderer) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('./libs/draco/');

    const ktx2Loader = new KTX2Loader();
    ktx2Loader.setTranscoderPath('./libs/basis/');
    ktx2Loader.detectSupport(renderer);

    this.#gltfLoader_ = new GLTFLoader();
    this.#gltfLoader_.setDRACOLoader(dracoLoader);
    this.#gltfLoader_.setKTX2Loader(ktx2Loader);
  }

  async loadAsync(url, onProgress) {
    const gltf = await this.#gltfLoader_.loadAsync(url, onProgress);
    return gltf.scene;
  }
};

let STREAMER_ = null;

function initialize(renderer) {
  STREAMER_ = new AssetStreamer(renderer);
}

async function loadAsync(url, onProgress) {
  return STREAMER_.loadAsync(url, onProgress);
}

export { initialize, loadAsync };