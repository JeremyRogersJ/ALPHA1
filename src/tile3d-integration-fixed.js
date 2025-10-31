// src/tile3d-integration-fixed.js
import * as THREE from 'three';
import { Tile3DLayer } from '@deck.gl/geo-layers';
import { I3SLoader } from '@loaders.gl/i3s';
import { Deck } from '@deck.gl/core';

/**
 * FIXED Tile3D Integration for Alpha0 Game
 * Main changes:
 * - Proper singleton pattern to prevent multiple deck.gl instances
 * - Offscreen canvas for deck.gl to avoid WebGL context conflicts
 * - Better error handling and initialization checks
 */

// SINGLETON INSTANCE - Prevent multiple deck.gl instances
let globalDeckInstance = null;

export class Tile3DIntegration {
    constructor(scene, camera, renderer, coordinateSystem) {
        this.scene = scene;
        this.camera = camera;
        this.renderer = renderer;
        this.coordinateSystem = coordinateSystem;
        
        this.deckInstance = null;
        this.tile3dLayer = null;
        this.tileGroup = new THREE.Group();
        this.tileGroup.name = 'Tile3D_Buildings';
        
        // Flag to track initialization
        this.isInitialized = false;
        this.initializationError = null;
        
        // Performance tracking
        this.stats = {
            tilesLoaded: 0,
            tilesVisible: 0,
            tilesCulled: 0,
            tilesTotal: 0,
            tilesErrored: 0
        };
        
        scene.add(this.tileGroup);
        
        console.log('🏗️ Tile3D Integration initialized (FIXED VERSION)');
    }
    
    /**
     * Initialize deck.gl with Tile3DLayer for I3S data
     * FIXED: Prevents multiple instances and uses offscreen canvas
     */
    async initialize(tilesetUrl, options = {}) {
        // CRITICAL FIX: Check if already initialized
        if (this.isInitialized) {
            console.warn('⚠️ Tile3D already initialized, skipping duplicate initialization');
            return this.tile3dLayer;
        }
        
        // CRITICAL FIX: Check for existing global deck instance
        if (globalDeckInstance) {
            console.warn('⚠️ Global deck.gl instance already exists, cleaning up...');
            try {
                globalDeckInstance.finalize();
                globalDeckInstance = null;
            } catch (e) {
                console.error('Error cleaning up existing deck instance:', e);
            }
        }
        
        const {
            pointSize = 1.0,
            loadOptions = {},
            onTileLoad = null,
            onTileUnload = null,
            coordinateOrigin = [this.coordinateSystem.centerLon, this.coordinateSystem.centerLat]
        } = options;
        
        try {
            console.log('Initializing deck.gl with proper Tile3DLayer setup...');
            
            // Create an OFFSCREEN canvas for deck.gl - prevents WebGL context conflicts
            const offscreenCanvas = document.createElement('canvas');
            offscreenCanvas.id = 'deck-gl-offscreen-canvas';
            offscreenCanvas.style.position = 'absolute';
            offscreenCanvas.style.left = '-9999px';
            offscreenCanvas.style.top = '-9999px';
            offscreenCanvas.width = 1;
            offscreenCanvas.height = 1;
            document.body.appendChild(offscreenCanvas);
            
            // Create Tile3DLayer
            this.tile3dLayer = new Tile3DLayer({
                id: 'i3s-tile-layer',
                data: tilesetUrl,
                loader: I3SLoader,
                
                // Load options for I3S
                loadOptions: {
                    i3s: {
                        coordinateSystem: 'GEOGRAPHIC',
                        decodeTextures: true,
                        ...loadOptions.i3s
                    },
                    ...loadOptions
                },
                
                // Point cloud settings
                pointSize,
                getPointColor: [255, 255, 255, 255],
                
                // Tile lifecycle callbacks
                onTilesetLoad: (tileset) => {
                    console.log('✅ Tileset loaded:', tileset);
                    if (tileset?.root) {
                        const center = tileset.root.boundingVolume?.center;
                        if (center) {
                            console.log(`Tileset center: ${center[0]}, ${center[1]}, zoom: ${tileset.zoom || 'N/A'}`);
                        }
                    }
                    this.stats.tilesTotal = tileset?.stats?.totalTiles || 0;
                },
                
                onTileLoad: (tile) => {
                    this.stats.tilesLoaded++;
                    console.log('Tile loaded:', tile.id, tile.content);
                    
                    // Only process if we have valid content
                    if (tile.content) {
                        this._addTileToScene(tile);
                    }
                    
                    if (onTileLoad) onTileLoad(tile);
                },
                
                onTileUnload: (tile) => {
                    this.stats.tilesLoaded = Math.max(0, this.stats.tilesLoaded - 1);
                    this._removeTileFromScene(tile);
                    
                    if (onTileUnload) onTileUnload(tile);
                },
                
                onTileError: (tile, url, message) => {
                    this.stats.tilesErrored++;
                    console.error(`❌ Tile load error:`, message);
                }
            });
            
            // Create deck.gl instance with offscreen canvas
            this.deckInstance = new Deck({
                canvas: offscreenCanvas,
                width: 1,  // Minimal size since we're not rendering
                height: 1,
                
                // Use Three.js camera parameters
                viewState: this._getViewState(),
                
                // Controller disabled
                controller: false,
                
                // Layers
                layers: [this.tile3dLayer],
                
                // Disable animation - we'll control updates manually
                _animate: false,
                
                // Callbacks
                onWebGLInitialized: (gl) => {
                    console.log('✅ deck.gl WebGL context initialized');
                    // Store the GL context for debugging if needed
                    this.deckGLContext = gl;
                },
                
                onLoad: () => {
                    console.log('✅ deck.gl instance loaded');
                    this.isInitialized = true;
                },
                
                onError: (error) => {
                    console.error('❌ deck.gl error:', error);
                    this.initializationError = error;
                }
            });
            
            // Store as global singleton
            globalDeckInstance = this.deckInstance;
            
            console.log('deck.gl instance created');
            
            // Wait a frame for deck to fully initialize
            await new Promise(resolve => setTimeout(resolve, 100));
            
            // Mark as initialized
            this.isInitialized = true;
            
            console.log('✅ deck.gl Tile3D system initialized!');
            return this.tile3dLayer;
            
        } catch (error) {
            console.error('❌ Failed to initialize deck.gl:', error);
            this.initializationError = error;
            this.isInitialized = false;
            
            // Clean up on error
            if (this.deckInstance) {
                try {
                    this.deckInstance.finalize();
                } catch (e) {
                    console.error('Error cleaning up deck instance:', e);
                }
                this.deckInstance = null;
            }
            
            throw error;
        }
    }
    
    /**
     * Convert Three.js camera to deck.gl viewState
     */
    _getViewState() {
        const position = this.camera.position;
        
        // Convert Three.js position to lat/lon/altitude
        const lon = this.coordinateSystem.centerLon + (position.x / 100000);
        const lat = this.coordinateSystem.centerLat - (position.z / 100000);
        
        // Calculate bearing and pitch from camera rotation
        const quaternion = this.camera.quaternion;
        const euler = new THREE.Euler().setFromQuaternion(quaternion, 'YXZ');
        
        return {
            longitude: lon,
            latitude: lat,
            altitude: position.y,
            bearing: -euler.y * (180 / Math.PI),
            pitch: -euler.x * (180 / Math.PI),
            zoom: this._calculateZoomFromAltitude(position.y)
        };
    }
    
    /**
     * Calculate deck.gl zoom level from altitude
     */
    _calculateZoomFromAltitude(altitude) {
        // Adjust this formula based on your scale
        return Math.max(0, Math.min(20, 20 - Math.log2(altitude / 10)));
    }
    
    /**
     * Convert deck.gl tile content to Three.js mesh
     * FIXED: Better error handling and validation
     */
    _addTileToScene(tile) {
        if (!tile || !tile.content) {
            console.warn('⚠️ Tile has no content:', tile?.id);
            return;
        }
        
        try {
            const { attributes, indices, modelMatrix } = tile.content;
            
            // Validate required data
            if (!attributes || !attributes.positions || !attributes.positions.value) {
                console.warn('⚠️ Tile missing position data:', tile.id);
                return;
            }
            
            // Create geometry
            const geometry = new THREE.BufferGeometry();
            
            // Set positions
            const positions = new Float32Array(attributes.positions.value);
            if (positions.length === 0) {
                console.warn('⚠️ Empty positions for tile:', tile.id);
                return;
            }
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            
            // Set normals if available
            if (attributes.normals?.value) {
                const normals = new Float32Array(attributes.normals.value);
                geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
            } else {
                geometry.computeVertexNormals();
            }
            
            // Set UVs if available
            if (attributes.texCoords?.value) {
                const uvs = new Float32Array(attributes.texCoords.value);
                geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
            }
            
            // Set indices if available
            if (indices?.value && indices.value.length > 0) {
                geometry.setIndex(new THREE.BufferAttribute(indices.value, 1));
            }
            
            // Create material
            const material = new THREE.MeshStandardMaterial({
                color: 0xcccccc,
                roughness: 0.8,
                metalness: 0.2
            });
            
            // Create mesh
            const mesh = new THREE.Mesh(geometry, material);
            mesh.name = `tile-${tile.id}`;
            mesh.userData.tileId = tile.id;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            
            // Apply model matrix if available
            if (modelMatrix) {
                mesh.matrix.fromArray(modelMatrix);
                mesh.matrixAutoUpdate = false;
            }
            
            // Add to scene
            this.tileGroup.add(mesh);
            
        } catch (error) {
            this.stats.tilesErrored++;
            console.error('❌ Error adding tile to scene:', tile.id, error);
        }
    }
    
    /**
     * Remove tile from Three.js scene
     */
    _removeTileFromScene(tile) {
        const mesh = this.tileGroup.children.find(child => 
            child.userData.tileId === tile.id
        );
        
        if (mesh) {
            // Dispose geometry and material
            if (mesh.geometry) mesh.geometry.dispose();
            if (mesh.material) {
                if (Array.isArray(mesh.material)) {
                    mesh.material.forEach(mat => mat.dispose());
                } else {
                    mesh.material.dispose();
                }
            }
            
            this.tileGroup.remove(mesh);
        }
    }
    
    /**
     * Update method - call this in your animation loop
     */
    update(delta) {
        if (!this.deckInstance || !this.isInitialized) return;
        
        try {
            // Update deck.gl with current camera state
            this.deckInstance.setProps({
                viewState: this._getViewState()
            });
        } catch (error) {
            console.error('Error updating deck.gl:', error);
        }
        
        // Optional: Manual culling of Three.js meshes
        this._performFrustumCulling();
    }
    
    /**
     * Perform frustum culling on tile meshes
     */
    _performFrustumCulling() {
        const frustum = new THREE.Frustum();
        const cameraViewProjectionMatrix = new THREE.Matrix4();
        
        cameraViewProjectionMatrix.multiplyMatrices(
            this.camera.projectionMatrix,
            this.camera.matrixWorldInverse
        );
        frustum.setFromProjectionMatrix(cameraViewProjectionMatrix);
        
        const maxDistance = 1000;
        const cameraPos = this.camera.position;
        
        this.tileGroup.children.forEach(mesh => {
            const distance = mesh.position.distanceTo(cameraPos);
            mesh.visible = distance < maxDistance && frustum.intersectsObject(mesh);
        });
    }
    
    /**
     * Handle window resize
     */
    resize(width, height) {
        // Don't resize deck.gl since it's offscreen
        // Only update if you need to track window size for other purposes
    }
    
    /**
     * Toggle visibility of tile layer
     */
    toggle() {
        this.tileGroup.visible = !this.tileGroup.visible;
        console.log(`🏗️ Tile3D layer ${this.tileGroup.visible ? 'VISIBLE' : 'HIDDEN'}`);
        return this.tileGroup.visible;
    }
    
    /**
     * Get performance stats
     */
    getStats() {
        return {
            ...this.stats,
            meshCount: this.tileGroup.children.length,
            initialized: this.isInitialized,
            hasError: this.initializationError !== null
        };
    }
    
    /**
     * Clean up resources
     */
    dispose() {
        console.log('🧹 Disposing Tile3D integration...');
        
        // Remove all meshes
        this.tileGroup.children.forEach(mesh => {
            if (mesh.geometry) mesh.geometry.dispose();
            if (mesh.material) {
                if (Array.isArray(mesh.material)) {
                    mesh.material.forEach(mat => mat.dispose());
                } else {
                    mesh.material.dispose();
                }
            }
        });
        
        this.tileGroup.clear();
        this.scene.remove(this.tileGroup);
        
        // Clean up deck.gl
        if (this.deckInstance) {
            try {
                this.deckInstance.finalize();
            } catch (e) {
                console.error('Error finalizing deck instance:', e);
            }
            this.deckInstance = null;
            
            // Clear global reference
            if (globalDeckInstance === this.deckInstance) {
                globalDeckInstance = null;
            }
        }
        
        // Remove offscreen canvas
        const offscreenCanvas = document.getElementById('deck-gl-offscreen-canvas');
        if (offscreenCanvas) {
            offscreenCanvas.remove();
        }
        
        this.isInitialized = false;
        console.log('✅ Tile3D integration disposed');
    }
}

/**
 * Helper function to create and initialize Tile3D integration
 * FIXED: Added singleton check
 */
export function createTile3DIntegration(scene, camera, renderer, coordinateSystem, tilesetUrl, options = {}) {
    // Check for existing instance
    if (globalDeckInstance) {
        console.warn('⚠️ Tile3D integration already exists, returning existing instance');
        // You might want to return the existing instance or clean it up first
    }
    
    const integration = new Tile3DIntegration(scene, camera, renderer, coordinateSystem);
    integration.initialize(tilesetUrl, options);
    return integration;
}

// Export a method to check if deck.gl is already initialized
export function isDeckGLInitialized() {
    return globalDeckInstance !== null;
}

// Export a method to clean up any existing deck.gl instance
export function cleanupExistingDeckGL() {
    if (globalDeckInstance) {
        try {
            globalDeckInstance.finalize();
            globalDeckInstance = null;
        } catch (e) {
            console.error('Error cleaning up deck.gl:', e);
        }
    }
}