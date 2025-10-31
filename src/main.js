import * as THREE from 'three';

import { App } from './app.js';

import * as LOAD from './asset-streamer.js';
import * as NOISE from './noise.js';
import * as MATH from './math.js';

import { CachedAssetStreamer, CachedAssetStreamerOptions } from './cached-asset-streamer.js';
import { ManagedGroup } from './managed-group.js';
import { InputManager } from './input-manager.js';


let STREAMER_ = null;

const TILE_SIZE = 20;
const TILE_RESOLUTION = 16;
const TILE_RANDOM_OBJECTS = 20;

class StreamingTile extends THREE.Group {

  #streamer_ = null;

  constructor(options) {
    super();

    this.#streamer_ = new CachedAssetStreamer(options);
  }

  dispose() {
    this.children.forEach((child) => {
      child.dispose();
    });

    this.removeFromParent();

    this.#streamer_.dispose();
  }

  async load(tilePos) {
    const groundGeometry = new THREE.PlaneGeometry(
        TILE_SIZE, TILE_SIZE, TILE_RESOLUTION, TILE_RESOLUTION);
    groundGeometry.rotateX(-Math.PI / 2);

    const positions = groundGeometry.attributes.position;
    for (let i = 0; i < positions.count * 3; i += 3) {
      const pos = new THREE.Vector3().fromArray(positions.array, i);
      const p = tilePos.clone().add(pos).multiplyScalar(0.1);
      const y = NOISE.noise2D(p.x, p.z);

      pos.y = y;

      positions.array[i + 0] = pos.x;
      positions.array[i + 1] = pos.y;
      positions.array[i + 2] = pos.z;
    }

    groundGeometry.computeVertexNormals();

    const groundMaterial = new THREE.MeshStandardMaterial({
      color: 0x808080,
      metalness: 0.0,
      roughness: 0.8,
    });
    groundMaterial.color.setHSL(NOISE.noise2D(tilePos.x, tilePos.z), 1.0, 0.5);

    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.castShadow = false;
    ground.receiveShadow = true;

    const trees = ['tree1.glb', 'tree2.glb', 'tree3.glb', 'tree4.glb', 'tree5.glb', 'tree6.glb', 'tree7.glb', 'tree8.glb'];
    // const trees = ['tree1.glb'];

    // Add 6 bushes to tree list
    trees.push(
        'bush01.glb', 'bush02.glb', 'bush03.glb', 'bush04.glb', 'bush05.glb', 'bush06.glb');

    const models = [];

    const tileRandom = NOISE.noise2D(tilePos.x, tilePos.z) * 1425;

    for (let i = 0; i < TILE_RANDOM_OBJECTS; i++) {
      // const randomIndex = Math.floor(Math.random() * trees.length);
      const offset = new THREE.Vector3(NOISE.noise1D(tileRandom + i), 0, NOISE.noise1D(tileRandom + i * 13 + 100));
      offset.multiplyScalar(TILE_SIZE / 2);
      const noiseSample = NOISE.noise1D(tileRandom + i);
      const randomIndex = Math.floor(MATH.remap(-1, 1, 0, trees.length - 1, noiseSample));
      // const model = await LOAD.loadAsync(`./resources/models/${trees[randomIndex]}`);
      // const model = await this.#streamer_.loadAsync(`./resources/models/${trees[randomIndex]}`);
      const model = await STREAMER_.loadAsync(`./resources/models/${trees[randomIndex]}`);

      const p = tilePos.clone().add(offset).multiplyScalar(0.1);
      const y = NOISE.noise2D(p.x, p.z);

      model.position.copy(offset);
      model.position.y = y;
      model.scale.setScalar(0.015);

      models.push(model);
    }

    const group = new ManagedGroup(false);
    group.add(...models);
    group.add(ground);
    group.position.copy(tilePos);

    this.add(group);
  }
};


const LOAD_DISTANCE = 75;
const NUM_TILES = 5;

class StreamingWorld extends THREE.Group {
  #tiles_ = {};
  #options_ = null;

  constructor(options) {
    super();

    this.#options_ = options;
  }

  step(timeElapsed, pos) {
    const posXZ = new THREE.Vector3(pos.x, 0, pos.z);

    // Round to the nearest tile
    const baseTilePos = posXZ.clone();
    baseTilePos.divideScalar(TILE_SIZE);
    baseTilePos.round();
    baseTilePos.multiplyScalar(TILE_SIZE);

    const newTiles = {};
    const oldTiles = this.#tiles_;

    for (let x = -NUM_TILES; x <= NUM_TILES; x++) {
      for (let z = -NUM_TILES; z <= NUM_TILES; z++) {
        const tilePos = new THREE.Vector3(
            baseTilePos.x + x * TILE_SIZE, 0, baseTilePos.z + z * TILE_SIZE);

        const dist = posXZ.distanceTo(tilePos);
        const key = `${tilePos.x},${tilePos.z}`;

        if (dist < LOAD_DISTANCE) {
          if (!oldTiles[key]) {
            console.log('Loading tile', key);
            const tile = new StreamingTile(this.#options_);
            tile.load(tilePos);
            this.add(tile);

            newTiles[key] = tile;
          } else {
            newTiles[key] = oldTiles[key];
            delete oldTiles[key];
          }
        } else {

        }
      }
    }

    for (let k in oldTiles) {
      oldTiles[k].dispose();
    }

    this.#tiles_ = newTiles;
  }
};


class StreamingProject extends App {

  #world_ = null;
  #inputManager_ = null;
  #sun_ = null;

  constructor() {
    super();
  }

  async onSetupProject(pane) {
    await this.loadRGBE('./resources/skybox/rosendal_park_sunset_1k.hdr');

    LOAD.initialize(this.Renderer);

    const SIZE = 20;
    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.position.set(5, 20, 5);
    light.target.position.set(0, 0, 0);
    light.castShadow = true;
    light.shadow.camera.left = -SIZE;
    light.shadow.camera.right = SIZE;
    light.shadow.camera.top = SIZE;
    light.shadow.camera.bottom = -SIZE;
    light.shadow.mapSize.set(4096, 4096);

    this.Scene.add(light);
    this.Scene.add(light.target);

    this.#inputManager_ = new InputManager();
    this.#inputManager_.initialize();

    this.#sun_ = light;

    const options = new CachedAssetStreamerOptions();
    options.renderer = this.Renderer;
    options.scene = this.Scene;
    options.camera = this.Camera;

    STREAMER_ = new CachedAssetStreamer(options);

    this.#world_ = new StreamingWorld(options);

    this.Scene.add(this.#world_);

    // const tile = new StreamingTile();
    // tile.load(new THREE.Vector3(0, 0, 0));
    // this.Scene.add(tile);

    // const tile2 = new StreamingTile();
    // tile2.load(new THREE.Vector3(0, 0, TILE_SIZE)).then(() => {
 
    // });
    // this.Scene.add(tile2);
  }

  #moveCamera_(timeElapsed) {
    const actions = this.#inputManager_.Actions;

    const cameraMovementSpeed = timeElapsed * 4;
    const moveForward = new THREE.Vector3(0, 0, -1);
    const moveRight = new THREE.Vector3(1, 0, 0);

    if (actions.forward) {
      this.Camera.position.addScaledVector(moveForward, cameraMovementSpeed);
    } else if (actions.backward) {
      this.Camera.position.addScaledVector(moveForward, -cameraMovementSpeed);
    }

    if (actions.left) {
      this.Camera.position.addScaledVector(moveRight, -cameraMovementSpeed);
    } else if (actions.right) {
      this.Camera.position.addScaledVector(moveRight, cameraMovementSpeed);
    }
  }

  onStep(timeElapsed, totalTime) {
    this.#moveCamera_(timeElapsed);

    // Update the sun position
    this.#sun_.position.set(this.Camera.position.x, 0, this.Camera.position.z);
    this.#sun_.position.add(new THREE.Vector3(5, 20, 5));
    this.#sun_.target.position.set(this.Camera.position.x, 0, this.Camera.position.z);

    this.#world_.step(timeElapsed, this.Camera.position);

    this.#inputManager_.step(timeElapsed);
  }
};


let APP_ = new StreamingProject();

window.addEventListener('DOMContentLoaded', async () => {
  await APP_.initialize();
});
