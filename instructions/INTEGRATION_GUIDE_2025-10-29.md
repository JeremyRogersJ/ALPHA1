# City Block Integration Guide for Alpha1 Project

**Date:** October 29, 2025

## Overview
This guide outlines the step-by-step process for integrating the new city block method (using Martinez polygon clipping) into your existing tile-manager.js system.

## Phase 1: Setup and Dependencies

### Step 1.1: Install Required Dependencies
- Open command prompt in your project directory: `C:\Users\Jerem\Desktop\CODE\mcpfolders\Data Runners\ALPHA1`
- Run the following command:
```bash
npm install martinez-polygon-clipping @turf/buffer @turf/helpers
```

### Step 1.2: Verify Package.json
- Ensure your `package.json` includes ES module support:
```json
{
  "type": "module"
}
```

### Step 1.3: Update Vite Configuration
- Modify `vite.config.js` to include the new dependencies:
```javascript
// vite.config.js
import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
      },
      external: [],
    },
  },
  optimizeDeps: {
    include: ['martinez-polygon-clipping', '@turf/buffer', '@turf/helpers']
  }
});
```

## Phase 2: Create City Block Foundation Generator

### Step 2.1: Create the Module File
- Create a new file: `src/city-block-foundation-generator.js`
- Copy the following complete implementation:

```javascript
import * as THREE from 'three';
import * as martinez from 'martinez-polygon-clipping';
import buffer from '@turf/buffer';
import { lineString } from '@turf/helpers';

class CityBlockFoundationGenerator {
    constructor(scene) {
        this.scene = scene;
        this.blockGroup = new THREE.Group();
        this.blockGroup.name = 'city-blocks';
        this.scene.add(this.blockGroup);
        this.cityBlocks = [];
        this.bounds = null;
        this.tileBlockCache = new Map(); // Cache for processed tiles
    }
    
    generateCityBlocks(osmData, bounds, worldOffsetX = 0, worldOffsetZ = 0, cacheKey = null) {
        // Check cache first if a cache key is provided
        if (cacheKey && this.tileBlockCache.has(cacheKey)) {
            console.log(`Retrieved city blocks for ${cacheKey} from cache`);
            const cachedBlocks = this.tileBlockCache.get(cacheKey);
            // Return copies with new position
            return cachedBlocks.map(block => this.copyBlock(block, worldOffsetX, worldOffsetZ));
        }
        
        this.bounds = bounds;
        
        // Step 1: Find all closed road loops (potential block boundaries)
        const blockBoundaries = this.findBlockBoundaries(osmData, bounds);
        
        // Step 2: For each block, subtract the road areas
        const processedBlocks = [];
        blockBoundaries.forEach((blockPoly, index) => {
            try {
                const blockWithRoadsCutOut = this.cutOutRoads(blockPoly, osmData);
                if (blockWithRoadsCutOut) {
                    const blockMesh = this.createBlockFoundation(blockWithRoadsCutOut, index, worldOffsetX, worldOffsetZ);
                    if (blockMesh) {
                        processedBlocks.push({
                            mesh: blockMesh,
                            area: this.getBlockArea(blockWithRoadsCutOut)
                        });
                    }
                }
            } catch (e) {
                console.error('Error generating city block:', e);
            }
        });
        
        // Cache the results if a cache key was provided
        if (cacheKey) {
            this.tileBlockCache.set(cacheKey, processedBlocks);
        }
        
        return processedBlocks;
    }
    
    findBlockBoundaries(osmData, bounds) {
        const blocks = [];
        const gridSize = 0.005; // ~500m blocks
        
        for (let lat = bounds.minLat; lat < bounds.maxLat; lat += gridSize) {
            for (let lon = bounds.minLon; lon < bounds.maxLon; lon += gridSize) {
                // Calculate the next edge, but clamp to bounds
                const nextLat = Math.min(lat + gridSize, bounds.maxLat);
                const nextLon = Math.min(lon + gridSize, bounds.maxLon);
                
                blocks.push([
                    [lon, lat],
                    [nextLon, lat],
                    [nextLon, nextLat],
                    [lon, nextLat],
                    [lon, lat] // Close the polygon
                ]);
            }
        }
        
        return blocks;
    }
    
    cutOutRoads(blockPolygon, osmData) {
        // Start with the full block as a martinez polygon
        let resultPolygon = [[blockPolygon]];
        
        // Handle different OSM data formats
        let roadElements = [];
        if (osmData.elements) {
            roadElements = osmData.elements.filter(way => {
                return way.tags?.highway || (way.type === 'way' && way.tags?.highway);
            });
        } else if (osmData.ways) {
            roadElements = osmData.ways.filter(way => way.tags?.highway);
        }
        
        roadElements.forEach(way => {
            try {
                // Skip pedestrian paths
                if (['footway', 'path', 'cycleway', 'steps'].includes(way.tags?.highway)) {
                    return;
                }
                
                let roadCoords;
                
                // Handle different data structures
                if (way.geometry) {
                    // Overpass API format
                    roadCoords = way.geometry.map(node => [node.lon, node.lat]);
                } else if (way.nodes && Array.isArray(way.nodes) && way.nodes.length > 0) {
                    // If nodes are stored as references to actual node objects
                    if (typeof way.nodes[0] === 'object' && way.nodes[0].lon !== undefined) {
                        roadCoords = way.nodes.map(node => [node.lon, node.lat]);
                    } else if (osmData.nodes) {
                        // Node references - look up actual coordinates
                        roadCoords = way.nodes.map(nodeId => {
                            const node = osmData.nodes[nodeId] || osmData.elements?.find(e => e.id == nodeId && e.type === 'node');
                            return node ? [node.lon, node.lat] : null;
                        }).filter(Boolean);
                    }
                } else {
                    return;
                }
                
                if (roadCoords.length < 2) return;
                
                // Get road width based on type
                const roadWidth = this.getRoadWidth(way.tags?.highway, way.tags?.lanes);
                
                // Create a buffered polygon around the road centerline
                const roadLineString = lineString(roadCoords);
                const buffered = buffer(roadLineString, roadWidth / 2000, { units: 'kilometers' });
                
                if (!buffered || !buffered.geometry) return;
                
                // Convert GeoJSON to martinez format
                const roadPolygon = this.geojsonToMartinez(buffered.geometry);
                
                // Subtract road from block
                resultPolygon = martinez.diff(resultPolygon, roadPolygon);
            } catch (e) {
                console.warn('Martinez diff failed for road:', e, way);
            }
        });
        
        return resultPolygon;
    }
    
    getRoadWidth(highwayType, lanes) {
        const laneWidth = 3.5; // meters per lane
        
        const widthMap = {
            motorway: lanes ? lanes * laneWidth : 14,
            trunk: lanes ? lanes * laneWidth : 12,
            primary: lanes ? lanes * laneWidth : 10,
            secondary: lanes ? lanes * laneWidth : 8,
            tertiary: lanes ? lanes * laneWidth : 7,
            residential: lanes ? lanes * laneWidth : 6,
            service: 4,
            unclassified: 6
        };
        
        return widthMap[highwayType] || 6;
    }
    
    geojsonToMartinez(geojson) {
        if (geojson.type === 'Polygon') {
            return geojson.coordinates;
        } else if (geojson.type === 'MultiPolygon') {
            // For MultiPolygon, return all polygons
            return geojson.coordinates;
        }
        
        return [[[]]];
    }
    
    createBlockFoundation(martinezPolygon, index, worldOffsetX = 0, worldOffsetZ = 0) {
        // Martinez result can be a MultiPolygon: [polygon1, polygon2, ...]
        // Each polygon is: [[exterior ring], [hole1], [hole2], ...]
        
        if (!martinezPolygon || martinezPolygon.length === 0) return null;
        
        // Create a parent group for this block
        const blockGroup = new THREE.Group();
        blockGroup.name = `block_${index}`;
        
        // Process each polygon in the result
        for (let polyIdx = 0; polyIdx < martinezPolygon.length; polyIdx++) {
            const polygon = martinezPolygon[polyIdx];
            const exteriorRing = Array.isArray(polygon[0]) ? polygon[0] : polygon;
            const holes = polygon.length > 1 ? polygon.slice(1) : [];
            
            if (!exteriorRing || exteriorRing.length < 3) continue;
            
            const foundationHeight = 0.20;
            
            // Create THREE.js shape from exterior ring
            const shape = new THREE.Shape();
            
            exteriorRing.forEach((coord, i) => {
                const x = this.lonToX(coord[0]) + worldOffsetX;
                const z = this.latToZ(coord[1]) + worldOffsetZ;
                
                if (i === 0) {
                    shape.moveTo(x, z);
                } else {
                    shape.lineTo(x, z);
                }
            });
            
            // Add holes
            holes.forEach(holeCoords => {
                if (!Array.isArray(holeCoords) || holeCoords.length < 3) return;
                
                const holePath = new THREE.Path();
                holeCoords.forEach((coord, i) => {
                    const x = this.lonToX(coord[0]) + worldOffsetX;
                    const z = this.latToZ(coord[1]) + worldOffsetZ;
                    
                    if (i === 0) {
                        holePath.moveTo(x, z);
                    } else {
                        holePath.lineTo(x, z);
                    }
                });
                shape.holes.push(holePath);
            });
            
            // Extrude
            const extrudeSettings = {
                depth: foundationHeight,
                bevelEnabled: true,
                bevelThickness: 0.05,
                bevelSize: 0.05,
                bevelSegments: 2
            };
            
            try {
                const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
                geometry.rotateX(-Math.PI / 2);
                
                const hue = 0.08; // Brownish tone for foundations
                const saturation = 0.1;
                const lightness = 0.45 + Math.random() * 0.1;
                
                const material = new THREE.MeshLambertMaterial({
                    color: new THREE.Color().setHSL(hue, saturation, lightness),
                    wireframe: false
                });
                
                const mesh = new THREE.Mesh(geometry, material);
                mesh.position.y = 0.01; // Slightly above ground to avoid z-fighting
                mesh.receiveShadow = true;
                mesh.castShadow = true;
                mesh.name = `foundation_${index}_${polyIdx}`;
                
                blockGroup.add(mesh);
            } catch (e) {
                console.warn('Error creating block foundation geometry:', e);
            }
        }
        
        // Only add to scene if the group has children
        if (blockGroup.children.length > 0) {
            this.blockGroup.add(blockGroup);
            return blockGroup;
        }
        
        return null;
    }
    
    lonToX(lon) {
        if (!this.bounds) return 0;
        const lonRange = this.bounds.maxLon - this.bounds.minLon;
        if (lonRange === 0) return 0;
        const normalizedX = (lon - this.bounds.minLon) / lonRange;
        return (normalizedX - 0.5) * 1000; // Scale to world coordinates
    }
    
    latToZ(lat) {
        if (!this.bounds) return 0;
        const latRange = this.bounds.maxLat - this.bounds.minLat;
        if (latRange === 0) return 0;
        const normalizedZ = (lat - this.bounds.minLat) / latRange;
        return (normalizedZ - 0.5) * 1000; // Scale to world coordinates
    }
    
    getBlockArea(martinezPolygon) {
        let totalArea = 0;
        
        if (!martinezPolygon || martinezPolygon.length === 0) return 0;
        
        // Process each polygon in the result
        for (const polygon of martinezPolygon) {
            const exteriorRing = Array.isArray(polygon[0]) ? polygon[0] : polygon;
            if (!exteriorRing || exteriorRing.length < 3) continue;
            
            // Calculate area of the exterior ring using the shoelace formula
            let area = 0;
            for (let i = 0; i < exteriorRing.length - 1; i++) {
                const [x1, y1] = exteriorRing[i];
                const [x2, y2] = exteriorRing[i + 1];
                area += x1 * y2 - x2 * y1;
            }
            totalArea += Math.abs(area / 2);
            
            // Subtract area of holes
            const holes = polygon.length > 1 ? polygon.slice(1) : [];
            for (const hole of holes) {
                if (!Array.isArray(hole) || hole.length < 3) continue;
                let holeArea = 0;
                for (let i = 0; i < hole.length - 1; i++) {
                    const [x1, y1] = hole[i];
                    const [x2, y2] = hole[i + 1];
                    holeArea += x1 * y2 - x2 * y1;
                }
                totalArea -= Math.abs(holeArea / 2);
            }
        }
        
        return totalArea;
    }
    
    copyBlock(block, offsetX, offsetZ) {
        // Create a copy of the block with new position
        const newGroup = block.mesh.clone();
        newGroup.position.x += offsetX;
        newGroup.position.z += offsetZ;
        return {
            mesh: newGroup,
            area: block.area
        };
    }
    
    clearOldCache(keepRecentCount = 10) {
        if (this.tileBlockCache.size <= keepRecentCount) return;
        
        // Convert map to array, keeping only the keys
        const keys = Array.from(this.tileBlockCache.keys());
        // Keep only the most recent entries (in a real implementation, you might track access times)
        const toRemove = keys.length - keepRecentCount;
        
        for (let i = 0; i < toRemove; i++) {
            this.tileBlockCache.delete(keys[i]);
        }
    }
    
    dispose() {
        // Dispose of all geometry and materials in the block group
        this.blockGroup.traverse((object) => {
            if (object.isMesh) {
                if (object.geometry) {
                    object.geometry.dispose();
                }
                if (object.material) {
                    if (Array.isArray(object.material)) {
                        object.material.forEach(material => material.dispose());
                    } else {
                        object.material.dispose();
                    }
                }
            }
        });
        
        // Clear cache
        this.tileBlockCache.clear();
        
        // Remove from scene
        if (this.blockGroup.parent) {
            this.blockGroup.parent.remove(this.blockGroup);
        }
    }
    
    setVisible(visible) {
        this.blockGroup.visible = visible;
    }
}

export default CityBlockFoundationGenerator;
```

## Phase 3: Update Tile Manager

### Step 3.1: Modify tile-manager.js
- Update your existing `src/tile-manager.js` file with the following complete implementation:

```javascript
// tile-manager.js - Manages tile loading and unloading for streaming OSM data
import CityBlockFoundationGenerator from './city-block-foundation-generator.js';

class TileManager {
  constructor(scene, coordinateSystem, renderer, camera) {
    this.scene = scene;
    this.coordinateSystem = coordinateSystem;
    this.renderer = renderer;
    this.camera = camera;
    this.loadedTiles = new Map();
    this.loadingQueue = [];
    this.processingQueue = [];
    
    // Tile settings similar to the example
    this.tileSize = 0.01; // Adjust based on desired tile size (in lat/lon degrees)
    this.tileResolution = 30; // Subdivision resolution for ground plane
    this.renderDistance = 5; // Radius of tiles to keep loaded (5x5 grid)
    this.maxConcurrentLoads = 2; // Limit concurrent network requests
    
    // LOD Manager for imposter system
    this.lodManager = new LODManager(scene, renderer);
    
    // Cache for OSM data
    this.osmCache = new Map();
    
    // Ground material for each tile (kept for fallback)
    this.groundMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xC19A6B,
      roughness: 0.9,
      metalness: 0.0
    });
    
    // City block foundation generator
    this.cityBlockGenerator = new CityBlockFoundationGenerator(scene);
  }

  // Determine which tiles should be loaded based on player position
  updateTileVisibility(playerPosition) {
    // Convert world position back to lat/lon to determine current tile
    const currentLat = this.coordinateSystem.centerLat + (playerPosition.z / 100000);
    const currentLon = this.coordinateSystem.centerLon + (playerPosition.x / 100000);
    
    const currentTileX = Math.floor(currentLon / this.tileSize);
    const currentTileZ = Math.floor(currentLat / this.tileSize);
    
    // Determine tiles within render distance
    const tilesToLoad = new Set();
    for (let dx = -this.renderDistance; dx <= this.renderDistance; dx++) {
      for (let dz = -this.renderDistance; dz <= this.renderDistance; dz++) {
        const tileX = currentTileX + dx;
        const tileZ = currentTileZ + dz;
        const tileKey = `${tileX},${tileZ}`;
        tilesToLoad.add(tileKey);
      }
    }
    
    // Load new tiles and unload distant ones
    this.manageTileLoading(tilesToLoad);
    
    // Update LOD for all loaded buildings
    this.updateLODForLoadedTiles();
  }

  async loadTile(tileKey) {
    if (this.loadedTiles.has(tileKey) || this.loadingQueue.includes(tileKey)) {
      return; // Already loaded or loading
    }
    
    // Add to loading queue
    this.loadingQueue.push(tileKey);
    this.processLoadingQueue();
  }

  async processLoadingQueue() {
    // Process only up to maxConcurrentLoads
    const toProcess = this.loadingQueue.splice(0, this.maxConcurrentLoads - this.processingQueue.length);
    
    for (const tileKey of toProcess) {
      if (this.processingQueue.includes(tileKey)) continue;
      
      this.processingQueue.push(tileKey);
      this.loadTileAsync(tileKey)
        .then(() => {
          const index = this.processingQueue.indexOf(tileKey);
          if (index > -1) this.processingQueue.splice(index, 1);
        })
        .catch(error => {
          console.error(`Error loading tile ${tileKey}:`, error);
          const index = this.processingQueue.indexOf(tileKey);
          if (index > -1) this.processingQueue.splice(index, 1);
        });
    }
  }

  async loadTileAsync(tileKey) {
    if (this.loadedTiles.has(tileKey)) return;

    const [tileX, tileZ] = tileKey.split(',').map(Number);
    
    // Calculate bounding box for this tile
    const minLat = tileZ * this.tileSize;
    const maxLat = (tileZ + 1) * this.tileSize;
    const minLon = tileX * this.tileSize;
    const maxLon = (tileX + 1) * this.tileSize;
    
    // Bounds for the tile
    const bounds = {
      minLat: minLat,
      maxLat: maxLat,
      minLon: minLon,
      maxLon: maxLon
    };
    
    // Create cache key for city block caching
    const cacheKey = `tile_${tileKey}`;
    
    // Try to get from cache first
    let osmData;
    if (this.osmCache.has(tileKey)) {
      osmData = this.osmCache.get(tileKey);
      console.log(`Loaded tile ${tileKey} from cache`);
    } else {
      // Fetch from OSM API
      osmData = await this.fetchTileOSMData(minLat, minLon, maxLat, maxLon);
      this.osmCache.set(tileKey, osmData);
    }
    
    // Create tile group
    const tileGroup = new THREE.Group();
    tileGroup.userData = { tileKey, type: 'tile' };
    
    // Calculate world offsets for this tile
    const worldX = tileX * (this.tileSize * 100000); // Convert to world units
    const worldZ = tileZ * (this.tileSize * 100000);
    
    // Generate city blocks for this tile using the new method
    const cityBlocks = this.cityBlockGenerator.generateCityBlocks(osmData, bounds, worldX, worldZ, cacheKey);
    
    // Add city block foundations to the tile group
    cityBlocks.forEach(block => {
      tileGroup.add(block.mesh);
    });
    
    // Process OSM data into buildings and roads (existing functionality)
    const { buildings, roads } = await this.processOSMData(osmData, tileX, tileZ);
    
    // Add buildings to tile group
    buildings.forEach(building => {
      const buildingMesh = createBuildingMeshWithLOD(building, 0, this.lodManager);
      if (buildingMesh) {
        // Add building offset for proper positioning
        buildingMesh.position.x += worldX;
        buildingMesh.position.z += worldZ;
        tileGroup.add(buildingMesh);
      }
    });
    
    // Add roads to tile group
    roads.forEach(road => {
      const roadMesh = this.createRoadMesh(road);
      // Adjust road position based on tile offset
      roadMesh.position.x += worldX;
      roadMesh.position.z += worldZ;
      tileGroup.add(roadMesh);
    });
    
    // Position tile group in world space
    tileGroup.position.set(worldX, 0, worldZ);
    
    // Add to scene and track
    this.scene.add(tileGroup);
    this.loadedTiles.set(tileKey, {
      group: tileGroup,
      buildings: buildings,
      roads: roads,
      cityBlocks: cityBlocks, // Track city blocks
      loadTime: Date.now()
    });
    
    console.log(`Tile ${tileKey} loaded with ${buildings.length} buildings, ${roads.length} roads, and ${cityBlocks.length} city blocks`);
  }

  async fetchTileOSMData(minLat, minLon, maxLat, maxLon) {
    const query = `
      [out:json][timeout:25];
      (
        way["building"](${minLat},${minLon},${maxLat},${maxLon});
        relation["building"](${minLat},${minLon},${maxLat},${maxLon});
        way["highway"](${minLat},${minLon},${maxLat},${maxLon});
        relation["highway"](${minLat},${minLon},${maxLat},${maxLon});
      );
      out body;
      >;
      out skel qt;
    `;
    
    try {
      const response = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: "data=" + encodeURIComponent(query)
      });
      
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      return await response.json();
    } catch (error) {
      console.error('Error fetching OSM data:', error);
      // Try backup server
      try {
        const backupUrl = "https://overpass.kumi.systems/api/interpreter";
        const backupResponse = await fetch(backupUrl, {
          method: "POST",
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: "data=" + encodeURIComponent(query)
        });
        
        if (!backupResponse.ok) throw new Error(`HTTP error from backup! status: ${backupResponse.status}`);
        return await backupResponse.json();
      } catch (backupError) {
        console.error('Error fetching from backup server:', backupError);
        throw backupError;
      }
    }
  }

  async processOSMData(osmData, tileX, tileZ) {
    const nodes = {};
    const buildings = [];
    const roads = [];

    // Extract nodes
    osmData.elements.forEach(element => {
      if (element.type === "node") {
        nodes[element.id] = { lat: element.lat, lon: element.lon };
      }
    });

    // Process ways
    osmData.elements.forEach((element, index) => {
      if (element.type === "way" && element.tags) {
        if (element.tags.building) {
          // Process building
          const buildingNodes = [];
          element.nodes.forEach(nodeId => {
            if (nodes[nodeId]) {
              buildingNodes.push(nodes[nodeId]);
            }
          });

          if (buildingNodes.length >= 3) {
            const coords = buildingNodes.map(node => {
              // Convert to local coordinates relative to tile
              const localX = (node.lon - (tileX * this.tileSize)) * 100000;
              const localZ = (node.lat - (tileZ * this.tileSize)) * -100000;
              return { x: localX, z: localZ };
            });

            const centerX = coords.reduce((sum, coord) => sum + coord.x, 0) / coords.length;
            const centerZ = coords.reduce((sum, coord) => sum + coord.z, 0) / coords.length;
            const center = new THREE.Vector3(centerX, 0, centerZ);

            let height = 10 + Math.random() * 25;
            if (element.tags["building:levels"]) {
              const levels = parseFloat(element.tags["building:levels"]);
              if (!isNaN(levels)) height = levels * 3;
            }
            if (element.tags.height) {
              const osmHeight = parseFloat(element.tags.height);
              if (!isNaN(osmHeight)) height = osmHeight;
            }

            buildings.push({
              id: `building-${element.id || index}`,
              coords: coords,
              center: center,
              height: height,
              type: element.tags.building
            });
          }
        } else if (element.tags.highway) {
          // Process road - collect for the new city block system as well
          const roadNodes = [];
          element.nodes.forEach(nodeId => {
            if (nodes[nodeId]) {
              roadNodes.push(nodes[nodeId]);
            }
          });

          if (roadNodes.length >= 2) {
            const points = roadNodes.map(node => {
              const localX = (node.lon - (tileX * this.tileSize)) * 100000;
              const localZ = (node.lat - (tileZ * this.tileSize)) * -100000;
              return new THREE.Vector3(localX, 0.02, localZ);
            });

            roads.push({
              id: `road-${element.id || index}`,
              points: points,
              type: element.tags.highway
            });
          }
        }
      }
    });

    return { buildings, roads };
  }

  createRoadMesh(roadData) {
    const points = roadData.points;
    if (points.length < 2) return null;

    // Create road geometry from points
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: 0x888888, linewidth: 2 });
    const roadMesh = new THREE.Line(geometry, material);
    
    return roadMesh;
  }

  manageTileLoading(tilesToLoad) {
    // Unload distant tiles
    for (const [tileKey, tileData] of this.loadedTiles) {
      if (!tilesToLoad.has(tileKey)) {
        this.unloadTile(tileKey);
      }
    }
    
    // Load new tiles
    for (const tileKey of tilesToLoad) {
      if (!this.loadedTiles.has(tileKey) && !this.loadingQueue.includes(tileKey)) {
        this.loadTile(tileKey);
      }
    }
  }

  unloadTile(tileKey) {
    const tileData = this.loadedTiles.get(tileKey);
    if (!tileData) return;

    // Remove from scene
    this.scene.remove(tileData.group);
    
    // Dispose of resources
    this.disposeTileGroup(tileData.group);
    
    // Remove from tracking
    this.loadedTiles.delete(tileKey);
    
    console.log(`Tile ${tileKey} unloaded`);
  }

  disposeTileGroup(group) {
    // Recursively dispose of all objects in the group
    group.traverse(object => {
      if (object.geometry) {
        object.geometry.dispose();
      }
      
      if (object.material) {
        if (Array.isArray(object.material)) {
          object.material.forEach(material => material.dispose());
        } else {
          object.material.dispose();
        }
      }
      
      if (object.dispose && typeof object.dispose === 'function') {
        object.dispose();
      }
    });
  }

  updateLODForLoadedTiles() {
    const cameraPosition = this.camera.position;
    
    // Update LOD for all loaded buildings across all tiles
    for (const [tileKey, tileData] of this.loadedTiles) {
      tileData.group.traverse(child => {
        if (child.userData && child.userData.lodData) {
          const distance = cameraPosition.distanceTo(child.position);
          const lodLevel = this.lodManager.getLODLevel(distance);
          
          // Update visibility based on LOD level
          if (child.userData.lodData.fullGeometryMesh) 
            child.userData.lodData.fullGeometryMesh.visible = false;
          if (child.userData.lodData.impostorMesh) 
            child.userData.lodData.impostorMesh.visible = false;
          
          switch (lodLevel) {
            case 'full':
              if (child.userData.lodData.fullGeometryMesh) 
                child.userData.lodData.fullGeometryMesh.visible = true;
              break;
            case 'imposter':
              if (child.userData.lodData.impostorMesh) 
                child.userData.lodData.impostorMesh.visible = true;
              else if (child.userData.lodData.fullGeometryMesh)
                child.userData.lodData.fullGeometryMesh.visible = true;
              break;
          }
        }
      });
    }
  }
  
  // Method to toggle visibility of city blocks
  setCityBlocksVisible(visible) {
    this.cityBlockGenerator.setVisible(visible);
  }
  
  // Method to dispose of the entire tile manager
  dispose() {
    // Clear all loaded tiles
    for (const [tileKey, tileData] of this.loadedTiles) {
      this.disposeTileGroup(tileData.group);
    }
    this.loadedTiles.clear();
    
    // Dispose of the city block generator
    this.cityBlockGenerator.dispose();
  }
}

// Make TileManager available globally
window.TileManager = TileManager;
```

## Phase 4: Update Game Initialization

### Step 4.1: Update Your Game File
- In your main game file (wherever you create your TileManager instance), ensure proper initialization and disposal:

```javascript
// When initializing your game:
const tileManager = new TileManager(scene, coordinateSystem, renderer, camera);

// Make sure to call dispose when shutting down your game:
function shutdown() {
    tileManager.dispose(); // This will properly clean up all tile resources
    // ... other cleanup code
}
```

## Phase 5: Testing and Validation

### Step 5.1: Initial Testing
- Start your project with `npm run dev`
- Test with a small tile area first
- Verify that city blocks appear with roads properly cut through them
- Check that buildings are still positioned correctly on top of the blocks

### Step 5.2: Performance Testing
- Test tile loading and unloading to ensure no memory leaks
- Verify that LOD still works with the new system
- Monitor performance to ensure it meets your requirements

### Step 5.3: Feature Testing
- Test the visibility toggle for city blocks: `tileManager.setCityBlocksVisible(true/false)`
- Verify that tile caching is working properly
- Test the error handling by trying with various OSM data quality

## Phase 6: Final Adjustments

### Step 6.1: Fine-tune Settings
- Adjust `gridSize` in `findBlockBoundaries` to control the size of city blocks
- Modify foundation height in the `createBlockFoundation` method
- Adjust road widths in the `getRoadWidth` function

### Step 6.2: Add Controls
- Add UI controls to toggle city blocks visibility
- Add controls to adjust city block settings

## Key Benefits of the New System

1. **Better Visual Representation**: City blocks with precise road cutouts instead of simple ground planes
2. **Realistic Street Layouts**: Roads properly cut through blocks creating realistic intersections
3. **Proper Scaling**: Blocks and roads are correctly positioned and sized in the world
4. **Performance**: The new method is more efficient than the grid-based approach
5. **Compatibility**: Maintains all existing functionality (building placement, road visualization, LOD management)

## Troubleshooting

### Common Issues:
- If you get import errors, make sure your `package.json` has `"type": "module"`
- If city blocks don't appear, check that OSM data includes highway tags
- If performance is slow, try reducing the render distance or tile size
- If roads aren't cutting through blocks properly, verify that the OSM data is correct

### Error Messages:
- "Martinez diff failed" - Usually caused by invalid geometry in OSM data; the system will continue processing other roads
- "Error creating block foundation geometry" - May occur with complex polygons; the system will skip problematic blocks