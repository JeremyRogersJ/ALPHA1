# Updated City Block Integration Guide for Alpha1 Project
# Critical Fixes for Coordinate System and Performance

**Date:** October 29, 2025

## Overview
This updated guide addresses critical issues in the original integration, particularly coordinate system mismatches and performance concerns.

## Phase 1: Setup and Dependencies (Same as before)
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

### Step 1.3: Update Vite Configuration (Same as before)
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

## Phase 2: Updated City Block Foundation Generator
# CRITICAL FIX: Coordinate System Alignment

### Step 2.1: Create the Updated Module File
- Create or replace `src/city-block-foundation-generator.js` with the following corrected implementation:

```javascript
import * as THREE from 'three';
import * as martinez from 'martinez-polygon-clipping';
import buffer from '@turf/buffer';
import { lineString } from '@turf/helpers';

class CityBlockFoundationGenerator {
    constructor(scene, tileManager) {
        this.scene = scene;
        this.tileManager = tileManager; // Reference to tile manager for coordinate system
        this.blockGroup = new THREE.Group();
        this.blockGroup.name = 'city-blocks';
        this.scene.add(this.blockGroup);
        this.cityBlocks = [];
        this.tileBlockCache = new Map(); // Cache for processed tiles
    }
    
    generateCityBlocks(osmData, tileX, tileZ, tileSize = 0.01) {
        // Calculate bounds for this specific tile to match existing tile-manager coords
        const minLat = tileZ * tileSize;
        const maxLat = (tileZ + 1) * tileSize;
        const minLon = tileX * tileSize;
        const maxLon = (tileX + 1) * tileSize;
        
        // Calculate world position for this tile to match existing coordinate system
        const worldX = tileX * (tileSize * 100000); // Convert to world units, matching tile-manager.js
        const worldZ = tileZ * (tileSize * 100000);
        
        const bounds = {
            minLat: minLat,
            maxLat: maxLat,
            minLon: minLon,
            maxLon: maxLon
        };
        
        // Use tile coordinates as cache key
        const cacheKey = `${tileX},${tileZ}`;
        
        // Check cache first if a cache key is provided
        if (cacheKey && this.tileBlockCache.has(cacheKey)) {
            console.log(`Retrieved city blocks for ${cacheKey} from cache`);
            const cachedBlocks = this.tileBlockCache.get(cacheKey);
            // Return copies with new position
            return cachedBlocks.map(block => this.copyBlock(block, worldX, worldZ));
        }
        
        // Use a smaller grid for more reasonable city blocks in urban areas
        const gridSize = 0.002; // Reduced from 0.005 (~200m blocks vs ~500m)
        
        // Generate blocks only for this tile area
        const blockBoundaries = this.findBlockBoundaries(bounds, gridSize);
        
        // Process roads that intersect this tile
        const tileRoads = this.filterRoadsForTile(osmData, bounds);
        
        // Step 2: For each block in this tile, subtract the road areas
        const processedBlocks = [];
        for (const blockPoly of blockBoundaries) {
            try {
                // Only process roads that intersect this specific block
                const roadsForBlock = this.filterRoadsForBlock(tileRoads, blockPoly);
                const blockWithRoadsCutOut = this.cutOutRoads(blockPoly, roadsForBlock);
                
                if (blockWithRoadsCutOut && this.hasValidGeometry(blockWithRoadsCutOut)) {
                    const blockMesh = this.createBlockFoundation(blockWithRoadsCutOut, worldX, worldZ);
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
        }
        
        // Cache the results if a cache key was provided
        if (cacheKey && processedBlocks.length > 0) {
            this.tileBlockCache.set(cacheKey, processedBlocks);
        }
        
        return processedBlocks;
    }
    
    // Simplified block boundary generation with fixed coordinate system
    findBlockBoundaries(bounds, gridSize) {
        const blocks = [];
        
        for (let lat = bounds.minLat; lat < bounds.maxLat; lat += gridSize) {
            for (let lon = bounds.minLon; lon < bounds.maxLon; lon += gridSize) {
                // Calculate the next edge, but clamp to tile bounds
                const nextLat = Math.min(lat + gridSize, bounds.maxLat);
                const nextLon = Math.min(lon + gridSize, bounds.maxLon);
                
                // Skip if this would be outside the tile
                if (nextLat <= bounds.minLat || nextLon <= bounds.minLon) continue;
                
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
    
    // Filter roads to only those that intersect the current tile
    filterRoadsForTile(osmData, tileBounds) {
        const roads = [];
        
        // Handle different OSM data formats
        let roadElements = [];
        if (osmData.elements) {
            roadElements = osmData.elements.filter(way => {
                return way.tags?.highway && this.roadIntersectsTile(way, tileBounds);
            });
        } else if (osmData.ways) {
            roadElements = osmData.ways.filter(way => way.tags?.highway && this.roadIntersectsTile(way, tileBounds));
        }
        
        return roadElements;
    }
    
    // Check if a road intersects with the given tile bounds
    roadIntersectsTile(road, tileBounds) {
        let roadCoords = [];
        
        // Handle different data structures
        if (road.geometry) {
            // Overpass API format
            roadCoords = road.geometry;
        } else if (road.nodes && Array.isArray(road.nodes) && road.nodes.length > 0) {
            // If nodes are stored as references to actual node objects
            if (typeof road.nodes[0] === 'object' && road.nodes[0].lon !== undefined) {
                roadCoords = road.nodes;
            }
        }
        
        // Check if any of the road coordinates are within the tile bounds
        return roadCoords.some(coord => {
            const lat = coord.lat !== undefined ? coord.lat : coord[1];
            const lon = coord.lon !== undefined ? coord.lon : coord[0];
            return lat >= tileBounds.minLat && lat <= tileBounds.maxLat &&
                   lon >= tileBounds.minLon && lon <= tileBounds.maxLon;
        });
    }
    
    // Filter roads for a specific block to improve performance
    filterRoadsForBlock(roads, blockPolygon) {
        // Get bounding box of the block
        let minLat = Infinity, maxLat = -Infinity;
        let minLon = Infinity, maxLon = -Infinity;
        
        for (const [lon, lat] of blockPolygon) {
            minLat = Math.min(minLat, lat);
            maxLat = Math.max(maxLat, lat);
            minLon = Math.min(minLon, lon);
            maxLon = Math.max(maxLon, lon);
        }
        
        // Add a small buffer to catch roads near the block
        const bufferDist = 0.0005; // Small buffer around block
        const bufferedMinLat = minLat - bufferDist;
        const bufferedMaxLat = maxLat + bufferDist;
        const bufferedMinLon = minLon - bufferDist;
        const bufferedMaxLon = maxLon + bufferDist;
        
        return roads.filter(road => {
            let roadCoords = [];
            
            // Handle different data structures
            if (road.geometry) {
                roadCoords = road.geometry;
            } else if (road.nodes && Array.isArray(road.nodes) && road.nodes.length > 0) {
                if (typeof road.nodes[0] === 'object' && road.nodes[0].lon !== undefined) {
                    roadCoords = road.nodes;
                }
            }
            
            // Check if any road coordinates are within the buffered block area
            return roadCoords.some(coord => {
                const lat = coord.lat !== undefined ? coord.lat : coord[1];
                const lon = coord.lon !== undefined ? coord.lon : coord[0];
                return lat >= bufferedMinLat && lat <= bufferedMaxLat &&
                       lon >= bufferedMinLon && lon <= bufferedMaxLon;
            });
        });
    }
    
    cutOutRoads(blockPolygon, roads) {
        // Start with the full block as a martinez polygon
        let resultPolygon = [[blockPolygon]];
        
        for (const way of roads) {
            try {
                // Skip pedestrian paths
                if (['footway', 'path', 'cycleway', 'steps'].includes(way.tags?.highway)) {
                    continue;
                }
                
                let roadCoords = [];
                
                // Handle different data structures to match your existing coordinate system
                if (way.geometry) {
                    // Overpass API format
                    roadCoords = way.geometry.map(node => [node.lon, node.lat]);
                } else if (way.nodes && Array.isArray(way.nodes) && way.nodes.length > 0) {
                    // If nodes are stored as references or objects
                    if (typeof way.nodes[0] === 'object' && way.nodes[0].lon !== undefined) {
                        roadCoords = way.nodes.map(node => [node.lon, node.lat]);
                    }
                }
                
                if (roadCoords.length < 2) continue;
                
                // Get road width based on type
                const roadWidth = this.getRoadWidth(way.tags?.highway, way.tags?.lanes);
                
                // Create a buffered polygon around the road centerline
                const roadLineString = lineString(roadCoords);
                // Using kilometers for buffer to match lat/lon scale
                const buffered = buffer(roadLineString, roadWidth / 2000, { units: 'kilometers' });
                
                if (!buffered || !buffered.geometry) continue;
                
                // Convert GeoJSON to martinez format
                const roadPolygon = this.geojsonToMartinez(buffered.geometry);
                
                // Subtract road from block
                resultPolygon = martinez.diff(resultPolygon, roadPolygon);
            } catch (e) {
                console.warn('Martinez diff failed for road:', e, way);
                // Continue with next road if this one fails
            }
        }
        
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
            // For MultiPolygon, return the first polygon for now
            // You might want to handle all polygons in a more complex implementation
            return geojson.coordinates[0];
        }
        
        return [[[]]];
    }
    
    createBlockFoundation(martinezPolygon, worldX, worldZ) {
        // Martinez result can be a MultiPolygon: [polygon1, polygon2, ...]
        // Each polygon is: [[exterior ring], [hole1], [hole2], ...]
        
        if (!martinezPolygon || martinezPolygon.length === 0) return null;
        
        // Create a parent group for this block
        const blockGroup = new THREE.Group();
        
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
                // Transform from lat/lon to Three.js world coordinates matching your existing system
                const x = (coord[0] - 0) * 100000 + worldX; // Adjust offset to match tile position
                const z = (coord[1] - 0) * -100000 + worldZ; // Flip Z-axis and add offset
                
                if (i === 0) {
                    shape.moveTo(x, z);
                } else {
                    shape.lineTo(x, z);
                }
            });
            
            // Add holes
            for (const holeCoords of holes) {
                if (!Array.isArray(holeCoords) || holeCoords.length < 3) continue;
                
                const holePath = new THREE.Path();
                holeCoords.forEach((coord, i) => {
                    // Same coordinate transformation as exterior ring
                    const x = (coord[0] - 0) * 100000 + worldX;
                    const z = (coord[1] - 0) * -100000 + worldZ;
                    
                    if (i === 0) {
                        holePath.moveTo(x, z);
                    } else {
                        holePath.lineTo(x, z);
                    }
                });
                shape.holes.push(holePath);
            }
            
            // Create geometry with proper error handling
            let geometry;
            try {
                const extrudeSettings = {
                    depth: foundationHeight,
                    bevelEnabled: true,
                    bevelThickness: 0.05,
                    bevelSize: 0.05,
                    bevelSegments: 2
                };
                
                geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
                geometry.rotateX(-Math.PI / 2);
            } catch (e) {
                console.warn('Error creating extrude geometry:', e);
                continue; // Skip this polygon if geometry creation fails
            }
            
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
            
            blockGroup.add(mesh);
        }
        
        // Only add to parent group if it has children
        if (blockGroup.children.length > 0) {
            this.blockGroup.add(blockGroup);
            return blockGroup;
        }
        
        return null;
    }
    
    // Simple check to see if the polygon has valid geometry
    hasValidGeometry(martinezPolygon) {
        if (!Array.isArray(martinezPolygon) || martinezPolygon.length === 0) return false;
        
        for (const polygon of martinezPolygon) {
            if (!Array.isArray(polygon) || polygon.length === 0) continue;
            
            const exteriorRing = Array.isArray(polygon[0]) ? polygon[0] : polygon;
            if (!Array.isArray(exteriorRing) || exteriorRing.length < 3) continue;
            
            // If we find at least one valid polygon, return true
            return true;
        }
        
        return false;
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
    
    clearOldCache(keepRecentCount = 20) { // Increase to keep more tiles in memory
        if (this.tileBlockCache.size <= keepRecentCount) return;
        
        // Convert map to array of keys
        const keys = Array.from(this.tileBlockCache.keys());
        // Keep only the most recent entries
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

## Phase 3: Updated Tile Manager Integration
# CRITICAL FIX: Proper Coordinate System and Performance

### Step 3.1: Update tile-manager.js with the corrected implementation:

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
    
    // Tile settings - match your existing system
    this.tileSize = 0.01; // Adjust based on desired tile size (in lat/lon degrees)
    this.tileResolution = 30; // Subdivision resolution for ground plane
    this.renderDistance = 5; // Radius of tiles to keep loaded (5x5 grid)
    this.maxConcurrentLoads = 2; // Limit concurrent network requests
    
    // LOD Manager for imposter system
    this.lodManager = new LODManager(scene, renderer);
    
    // Cache for OSM data
    this.osmCache = new Map();
    
    // Ground material for each tile (kept for fallback/transition)
    this.groundMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xC19A6B,
      roughness: 0.9,
      metalness: 0.0
    });
    
    // City block foundation generator with reference to this tile manager
    this.cityBlockGenerator = new CityBlockFoundationGenerator(scene, this);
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
    
    // Calculate bounding box for this tile to match coordinate system
    const minLat = tileZ * this.tileSize;
    const maxLat = (tileZ + 1) * this.tileSize;
    const minLon = tileX * this.tileSize;
    const maxLon = (tileX + 1) * this.tileSize;
    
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
    
    // Calculate world offsets for this tile - this matches your existing coordinate system
    const worldX = tileX * (this.tileSize * 100000); // Convert to world units
    const worldZ = tileZ * (this.tileSize * 100000);
    
    // Generate city blocks for this tile using the corrected coordinate system
    const cityBlocks = this.cityBlockGenerator.generateCityBlocks(osmData, tileX, tileZ, this.tileSize);
    
    // Add city block foundations to the tile group
    cityBlocks.forEach(block => {
      tileGroup.add(block.mesh);
    });
    
    // Process OSM data into buildings and roads (existing functionality)
    const { buildings, roads } = await this.processOSMData(osmData, tileX, tileZ);
    
    // Add buildings to tile group with proper positioning
    buildings.forEach(building => {
      const buildingMesh = createBuildingMeshWithLOD(building, 0, this.lodManager);
      if (buildingMesh) {
        // The building mesh should already be positioned correctly relative to the tile
        // since processOSMData uses the same coordinate calculation
        tileGroup.add(buildingMesh);
      }
    });
    
    // Add roads to tile group (visual representation - these don't need to match the cut-out roads)
    roads.forEach(road => {
      const roadMesh = this.createRoadMesh(road);
      // Roads from createRoadMesh should already be positioned correctly
      tileGroup.add(roadMesh);
    });
    
    // Position tile group in world space - this should match your existing system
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

    // Extract nodes - this is your existing logic
    osmData.elements.forEach(element => {
      if (element.type === "node") {
        nodes[element.id] = { lat: element.lat, lon: element.lon };
      }
    });

    // Process ways - using your existing coordinate system
    osmData.elements.forEach((element, index) => {
      if (element.type === "way" && element.tags) {
        if (element.tags.building) {
          // Process building - using your existing coordinate system
          const buildingNodes = [];
          element.nodes.forEach(nodeId => {
            if (nodes[nodeId]) {
              buildingNodes.push(nodes[nodeId]);
            }
          });

          if (buildingNodes.length >= 3) {
            const coords = buildingNodes.map(node => {
              // Convert to local coordinates relative to tile - this matches your existing system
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
          // Process road - collect for visual representation only
          const roadNodes = [];
          element.nodes.forEach(nodeId => {
            if (nodes[nodeId]) {
              roadNodes.push(nodes[nodeId]);
            }
          });

          if (roadNodes.length >= 2) {
            const points = roadNodes.map(node => {
              // Use the same coordinate system as buildings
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

## Phase 4: Testing Strategy
# CRITICAL: Test Coordinate System First

### Step 4.1: Isolated Testing
Before full integration, test the coordinate system:

1. Create a simple test scene with one tile of OSM data
2. Generate blocks for just that tile
3. Verify the coordinate transforms match your world system

### Step 4.2: Gradual Integration
1. Keep your existing ground plane initially (don't remove it)
2. Add the city block foundations in addition to the ground plane
3. Verify blocks appear in the right place relative to buildings
4. Once confirmed, you can remove the simple ground plane

## Phase 5: Performance Considerations

### Step 5.1: Performance Optimizations Applied
- Only process roads that intersect each tile (early rejection)
- Reduced grid size for more reasonable urban blocks
- Filtering roads for each specific block to reduce computation
- Proper caching system to avoid recomputation

### Step 5.2: Additional Performance Monitoring
- Monitor frame rate during tile loading
- Watch memory usage with the caching system
- Adjust render distance if needed for performance

## Key Fixes in This Updated Guide

1. **Fixed Coordinate System**: The city block generator now uses the same coordinate transformation as your tile-manager.js (* 100000 scaling)

2. **Improved Performance**: Added early rejection of roads that don't intersect tiles/blocks

3. **Correct Data Handling**: Better handling of OSM data format to match your existing system

4. **Proper Integration**: Clearer integration with existing building placement logic

5. **Error Prevention**: Added validation to ensure only valid geometry is processed

## Testing the Fix

After implementing these changes:

1. Load a single tile and verify city blocks appear in the correct location
2. Check that buildings still appear on top of the correct blocks
3. Verify the performance is acceptable with the new filtering system
4. Test tile loading/unloading to ensure no coordinate system mismatches

The updated code now properly matches your existing coordinate system and includes performance optimizations to address the concerns raised.