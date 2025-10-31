// src/tile3d-integration.js
import * as THREE from 'three';
import { Tile3DLayer } from '@deck.gl/geo-layers';
import { I3SLoader } from '@loaders.gl/i3s';
import { Deck } from '@deck.gl/core';

/**
 * Tile3D Integration for Alpha0 Game
 * Integrates deck.gl Tile3DLayer with Three.js for I3S tile streaming
 * FIXED: Added null checks, updated loader options, improved error handling
 */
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
        
        // Performance tracking
        this.stats = {
            tilesLoaded: 0,
            tilesVisible: 0,
            tilesCulled: 0,
            tilesTotal: 0,
            tilesErrored: 0
        };
        
        scene.add(this.tileGroup);
        
        console.log('🏗️ Tile3D Integration initialized');
    }
    
    /**
     * Initialize deck.gl with Tile3DLayer for I3S data
     * @param {string} tilesetUrl - URL to I3S tileset (e.g., ArcGIS SceneServer)
     * @param {Object} options - Configuration options
     */
    async initialize(tilesetUrl, options = {}) {
        const {
            pointSize = 1.0,
            loadOptions = {},
            onTileLoad = null,
            onTileUnload = null,
            coordinateOrigin = [this.coordinateSystem.centerLon, this.coordinateSystem.centerLat]
        } = options;
        
        // Create Tile3DLayer
        this.tile3dLayer = new Tile3DLayer({
            id: 'i3s-tile-layer',
            data: tilesetUrl,
            loader: I3SLoader,
            
            // Load options for I3S (updated to @loaders.gl v4.x API - removed unsupported options)
            loadOptions: {
                i3s: {
                    coordinateSystem: 'GEOGRAPHIC',
                    decodeTextures: true,
                    ...loadOptions.i3s
                },
                ...loadOptions
            },
            
            // Point cloud settings (if needed)
            pointSize,
            getPointColor: [255, 255, 255, 255],
            
            // Tile lifecycle callbacks
            onTilesetLoad: (tileset) => {
                console.log('✅ I3S Tileset loaded:', tileset);
                this.stats.tilesTotal = tileset.stats?.totalTiles || 0;
            },
            
            onTileLoad: (tile) => {
                this.stats.tilesLoaded++;
                console.log(`📦 Tile loaded: ${tile.id} (${this.stats.tilesLoaded} total)`);
                
                // Convert deck.gl tile to Three.js mesh
                this._addTileToScene(tile);
                
                if (onTileLoad) onTileLoad(tile);
            },
            
            onTileUnload: (tile) => {
                this.stats.tilesLoaded--;
                console.log(`🗑️ Tile unloaded: ${tile.id}`);
                
                // Remove tile from Three.js scene
                this._removeTileFromScene(tile);
                
                if (onTileUnload) onTileUnload(tile);
            },
            
            onTileError: (tile, url, message) => {
                this.stats.tilesErrored++;
                console.error(`❌ Tile load error: ${tile?.id || 'unknown'}`, message);
            },
            
            // Mesh color accessor (for debugging or styling)
            _getMeshColor: (tile) => {
                // Return white by default, or customize based on tile properties
                return [255, 255, 255];
            }
        });
        
        // Create deck.gl instance WITHOUT rendering - only use for tile management
        this.deckInstance = new Deck({
            // CRITICAL FIX: Don't use the same canvas - create offscreen deck.gl
            canvas: document.createElement('canvas'),
            width: window.innerWidth,
            height: window.innerHeight,
            
            // Use Three.js camera parameters
            viewState: this._getViewState(),
            
            // Controller disabled - we handle controls in Three.js
            controller: false,
            
            // Don't share Three.js WebGL context - let deck.gl create its own
            // This prevents the feedback loop and white screen issues
            
            // Layers
            layers: [this.tile3dLayer],
            
            // Disable automatic rendering - we only use deck.gl for tile loading
            _animate: false,
            
            // Callbacks
            onWebGLInitialized: (gl) => {
                console.log('✅ deck.gl WebGL context initialized (offscreen)');
            },
            
            onAfterRender: () => {
                // Update stats after deck.gl processes tiles
                this._updateStats();
            }
        });
        
        console.log('✅ Tile3DLayer initialized with I3S loader');
        console.log('📍 Tileset URL:', tilesetUrl);
        
        return this.tile3dLayer;
    }
    
    /**
     * Convert Three.js camera to deck.gl viewState
     */
    _getViewState() {
        const position = this.camera.position;
        
        // Convert Three.js position to lat/lon/altitude
        // Assuming your coordinate system uses GPS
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
        // Higher altitude = lower zoom level
        return Math.max(0, Math.min(20, 20 - Math.log2(altitude / 10)));
    }
    
    /**
     * Convert deck.gl tile content to Three.js mesh
     * FIXED: Added comprehensive null checks and error handling
     */
    _addTileToScene(tile) {
        // Validate tile has content
        if (!tile || !tile.content) {
            console.warn('⚠️ Tile has no content:', tile?.id);
            return;
        }
        
        try {
            // Extract mesh data from tile
            const { attributes, indices, material, modelMatrix } = tile.content;
            
            // CRITICAL FIX: Validate attributes exist and have data
            if (!attributes) {
                console.warn('⚠️ Tile has no attributes:', tile.id);
                return;
            }
            
            if (!attributes.positions) {
                console.warn('⚠️ Tile has no position data:', tile.id);
                return;
            }
            
            // CRITICAL FIX: Validate positions buffer exists and has data
            if (!attributes.positions.value || attributes.positions.value.byteLength === 0) {
                console.warn('⚠️ Tile positions buffer is empty:', tile.id);
                return;
            }
            
            // Create Three.js geometry
            const geometry = new THREE.BufferGeometry();
            
            // FIXED: Safely create positions buffer
            try {
                const positions = new Float32Array(attributes.positions.value);
                if (positions.length === 0) {
                    console.warn('⚠️ Tile has zero positions:', tile.id);
                    return;
                }
                geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            } catch (error) {
                console.error('❌ Error creating position buffer for tile:', tile.id, error);
                return;
            }
            
            // FIXED: Safely add normals if available
            if (attributes.normals && attributes.normals.value && attributes.normals.value.byteLength > 0) {
                try {
                    const normals = new Float32Array(attributes.normals.value);
                    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
                } catch (error) {
                    console.warn('⚠️ Error adding normals, computing instead:', tile.id);
                    geometry.computeVertexNormals();
                }
            } else {
                geometry.computeVertexNormals();
            }
            
            // FIXED: Safely add UVs if available
            if (attributes.texCoords && attributes.texCoords.value && attributes.texCoords.value.byteLength > 0) {
                try {
                    const uvs = new Float32Array(attributes.texCoords.value);
                    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
                } catch (error) {
                    console.warn('⚠️ Error adding UVs:', tile.id, error);
                }
            }
            
            // FIXED: Safely add indices if available
            if (indices && indices.value && indices.value.length > 0) {
                try {
                    geometry.setIndex(new THREE.BufferAttribute(indices.value, 1));
                } catch (error) {
                    console.warn('⚠️ Error adding indices:', tile.id, error);
                }
            }
            
            // Create material
            let threeMaterial;
            if (material && material.pbrMetallicRoughness) {
                // PBR material from I3S
                const baseColor = material.pbrMetallicRoughness.baseColorFactor || [1, 1, 1, 1];
                threeMaterial = new THREE.MeshStandardMaterial({
                    color: new THREE.Color(baseColor[0], baseColor[1], baseColor[2]),
                    metalness: material.pbrMetallicRoughness.metallicFactor || 0,
                    roughness: material.pbrMetallicRoughness.roughnessFactor || 1,
                    transparent: baseColor[3] < 1.0,
                    opacity: baseColor[3]
                });
                
                // Load base color texture if available
                if (material.pbrMetallicRoughness.baseColorTexture) {
                    console.log('Texture loading needed for tile:', tile.id);
                }
            } else {
                // Fallback material
                threeMaterial = new THREE.MeshStandardMaterial({
                    color: 0xcccccc,
                    roughness: 0.8,
                    metalness: 0.2
                });
            }
            
            // Create mesh
            const mesh = new THREE.Mesh(geometry, threeMaterial);
            mesh.name = `tile-${tile.id}`;
            mesh.userData.tileId = tile.id;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            
            // Apply model matrix transform
            if (modelMatrix) {
                mesh.matrix.fromArray(modelMatrix);
                mesh.matrixAutoUpdate = false;
            }
            
            // Add to tile group
            this.tileGroup.add(mesh);
            
            console.log(`✅ Added tile mesh to scene: ${tile.id}`);
            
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
            console.log(`🗑️ Removed tile mesh from scene: ${tile.id}`);
        }
    }
    
    /**
     * Update stats for performance monitoring
     */
    _updateStats() {
        this.stats.tilesVisible = this.tileGroup.children.length;
        this.stats.tilesCulled = this.stats.tilesLoaded - this.stats.tilesVisible;
    }
    
    /**
     * Update method - call this in your animation loop
     */
    update(delta) {
        if (!this.deckInstance) return;
        
        // Update deck.gl with current camera state
        this.deckInstance.setProps({
            viewState: this._getViewState()
        });
        
        // deck.gl will automatically handle:
        // - Frustum culling
        // - LOD selection
        // - Tile loading/unloading
        
        // Optional: Manual culling of Three.js meshes based on camera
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
        
        const maxDistance = 1000; // Adjust based on performance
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
        if (this.deckInstance) {
            this.deckInstance.setProps({ width, height });
        }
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
            meshCount: this.tileGroup.children.length
        };
    }
    
    /**
     * Clean up resources
     */
    dispose() {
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
        
        if (this.deckInstance) {
            this.deckInstance.finalize();
        }
        
        console.log('🧹 Tile3D integration disposed');
    }
}

/**
 * Helper function to create and initialize Tile3D integration
 */
export function createTile3DIntegration(scene, camera, renderer, coordinateSystem, tilesetUrl, options = {}) {
    const integration = new Tile3DIntegration(scene, camera, renderer, coordinateSystem);
    integration.initialize(tilesetUrl, options);
    return integration;
}
