import * as THREE from 'three';
import { Tile3DLayer } from '@deck.gl/geo-layers';
import { I3SLoader } from '@loaders.gl/i3s';
import { Deck } from '@deck.gl/core';

/**
 * Tile3DIntegration - Proper deck.gl integration
 * Uses deck.gl to render I3S tiles on its own canvas, with Three.js overlaid
 */
export class Tile3DIntegration {
    constructor(scene, camera) {
        this.scene = scene;
        this.camera = camera;
        this.deckInstance = null;
        this.tileLayer = null;
        this.isInitialized = false;
        
        // Asunción, Paraguay coordinates
        this.origin = {
            longitude: -57.63,
            latitude: -25.30,
            altitude: 0
        };
        
        // Initialize deck.gl
        this.initializeDeckGL();
    }
    
    initializeDeckGL() {
        console.log('Initializing deck.gl with proper Tile3DLayer setup...');
        
        // Get the deck canvas element
        const deckCanvas = document.getElementById('deck-canvas');
        if (!deckCanvas) {
            console.error('deck-canvas element not found!');
            return;
        }
        
        // Calculate initial view state from Three.js camera
        const initialViewState = this._getViewState();
        
        // Create deck.gl instance with proper configuration
        this.deckInstance = new Deck({
            canvas: deckCanvas,
            width: window.innerWidth,
            height: window.innerHeight,
            
            // Initial view state
            initialViewState: initialViewState,
            
            // Disable deck.gl's built-in controller since we control via Three.js
            controller: false,
            
            // Callbacks
            onWebGLInitialized: (gl) => {
                console.log('✅ deck.gl WebGL context initialized');
                this.gl = gl;
            },
            
            onLoad: () => {
                console.log('✅ deck.gl instance loaded');
                this.initializeTileLayer();
            },
            
            onError: (error) => {
                console.error('❌ deck.gl error:', error);
            },
            
            // Performance settings
            parameters: {
                clearColor: [0, 0, 0, 0], // Transparent background
                depthTest: true,
                depthFunc: 0x0203, // GL_LEQUAL
                cullFace: true,
                cullFaceMode: 0x0405, // GL_BACK
            },
            
            // Effects
            effects: []
        });
        
        this.isInitialized = true;
        console.log('deck.gl instance created');
    }
    
    initializeTileLayer() {
        console.log('Initializing Tile3DLayer...');
        
        // Create the Tile3DLayer with I3S data
        this.tileLayer = new Tile3DLayer({
            id: 'tile-3d-layer',
            
            // San Francisco Buildings I3S service (from deck.gl example)
            data: 'https://tiles.arcgis.com/tiles/z2tnIkrLQ2BRzr6P/arcgis/rest/services/SanFrancisco_Bldgs/SceneServer/layers/0',
            
            // Use I3S loader
            loader: I3SLoader,
            
            // Loader options
            loadOptions: {
                i3s: {
                    coordinateSystem: 'cartographic-meters',
                    decodeTextures: true,
                    useCompressedTextures: true
                }
            },
            
            // Rendering options
            opacity: 1.0,
            pointSize: 2,
            
            // Callbacks
            onTilesetLoad: (tileset) => {
                console.log('✅ Tileset loaded:', tileset);
                
                // Get tileset bounds and center
                const { cartographicCenter, zoom } = tileset;
                if (cartographicCenter) {
                    const [longitude, latitude] = cartographicCenter;
                    console.log(`Tileset center: ${longitude}, ${latitude}, zoom: ${zoom}`);
                    
                    // Optional: Update camera to look at tileset center
                    // You can uncomment this to auto-center on the loaded tileset
                    /*
                    this.deckInstance.setProps({
                        initialViewState: {
                            longitude,
                            latitude,
                            zoom: zoom + 2,
                            pitch: 45,
                            bearing: 0
                        }
                    });
                    */
                }
            },
            
            onTileLoad: (tile) => {
                console.log('Tile loaded:', tile.id, tile.content);
            },
            
            onTileUnload: (tile) => {
                console.log('Tile unloaded:', tile.id);
            },
            
            onTileError: (tile, message, url) => {
                console.error('Tile error:', message, url);
            },
            
            // Visibility control
            visible: true,
            pickable: false,
            
            // Update triggers
            updateTriggers: {
                visible: true
            }
        });
        
        // Set the layer on deck.gl instance
        this.deckInstance.setProps({
            layers: [this.tileLayer]
        });
        
        console.log('Tile3DLayer added to deck.gl');
    }
    
    /**
     * Convert Three.js camera to deck.gl view state
     */
    _getViewState() {
        if (!this.camera) {
            return {
                longitude: this.origin.longitude,
                latitude: this.origin.latitude,
                zoom: 14,
                pitch: 45,
                bearing: 0
            };
        }
        
        // Convert Three.js camera position to GPS coordinates
        // This is a simplified conversion - you may need to adjust based on your coordinate system
        const metersPerDegree = 111320; // Approximate meters per degree at equator
        
        const longitude = this.origin.longitude + (this.camera.position.x / metersPerDegree);
        const latitude = this.origin.latitude + (this.camera.position.z / metersPerDegree);
        
        // Calculate zoom from camera height
        const height = this.camera.position.y;
        const zoom = Math.max(10, Math.min(20, 18 - Math.log2(height / 100)));
        
        // Calculate pitch and bearing from camera rotation
        const pitch = Math.max(0, Math.min(85, -this.camera.rotation.x * 180 / Math.PI));
        const bearing = this.camera.rotation.y * 180 / Math.PI;
        
        return {
            longitude,
            latitude,
            zoom,
            pitch,
            bearing,
            maxPitch: 85,
            minZoom: 10,
            maxZoom: 20
        };
    }
    
    /**
     * Update deck.gl view to match Three.js camera
     */
    update(delta) {
        if (!this.isInitialized || !this.deckInstance) {
            return;
        }
        
        // Sync deck.gl viewState with Three.js camera
        const viewState = this._getViewState();
        
        // Update deck.gl view
        this.deckInstance.setProps({
            viewState: viewState
        });
        
        // Force deck.gl to render
        this.deckInstance.redraw(true);
    }
    
    /**
     * Handle window resize
     */
    onResize(width, height) {
        if (!this.deckInstance) return;
        
        console.log(`Resizing deck.gl to ${width}x${height}`);
        this.deckInstance.setProps({
            width: width,
            height: height
        });
    }
    
    /**
     * Toggle tile layer visibility
     */
    toggleTileLayer(visible) {
        if (!this.tileLayer) return;
        
        console.log(`Setting tile layer visibility to ${visible}`);
        this.deckInstance.setProps({
            layers: [
                this.tileLayer.clone({
                    visible: visible
                })
            ]
        });
    }
    
    /**
     * Clean up resources
     */
    dispose() {
        console.log('Disposing Tile3DIntegration...');
        
        if (this.deckInstance) {
            this.deckInstance.finalize();
            this.deckInstance = null;
        }
        
        this.tileLayer = null;
        this.isInitialized = false;
    }
    
    /**
     * Get debug info
     */
    getDebugInfo() {
        if (!this.deckInstance || !this.tileLayer) {
            return { status: 'Not initialized' };
        }
        
        const viewState = this.deckInstance.viewState;
        const layers = this.deckInstance.props.layers;
        
        return {
            status: 'Active',
            viewState: viewState,
            layerCount: layers.length,
            tileLayerVisible: this.tileLayer.props.visible,
            deckGLVersion: this.deckInstance.VERSION || 'Unknown'
        };
    }
}

export default Tile3DIntegration;
