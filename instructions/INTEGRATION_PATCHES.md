# Critical Integration Patches for City Block System

## Overview
This patch file addresses critical issues identified in the integration that would prevent the system from working correctly.

## Patch 1: Fix Missing Imports in tile-manager.js

### Problem:
- Missing imports for THREE, LODManager, and building creation functions
- Missing definition of LODManager class

### Solution:
Update the top of tile-manager.js to include required imports:

```javascript
// tile-manager.js - Manages tile loading and unloading for streaming OSM data
import * as THREE from 'three';
import CityBlockFoundationGenerator from './city-block-foundation-generator.js';
import LODManager from './lod-manager.js';  // Update path as needed

// Import building creation function from your Buildings.js file
// NOTE: You'll need to replace this with the actual function name from your Buildings.js
import { createBuildingMeshWithLOD } from './Buildings.js'; // Replace with correct path/function name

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
  // ... rest of the class remains unchanged
}
```

## Patch 2: Fix Coordinate System Mismatch in City Block Generator

### Problem:
The coordinate transformation in city-block-foundation-generator.js incorrectly uses 0 instead of tile coordinates.

### Solution:
Replace the coordinate transformation in the createBlockFoundation method:

```javascript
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
            // CORRECTED: Transform from lat/lon to Three.js world coordinates matching your existing system
            // Calculate the tile coordinates that correspond to worldX and worldZ
            const tileX = worldX / (this.tileManager.tileSize * 100000);
            const tileZ = worldZ / (this.tileManager.tileSize * 100000);
            
            // Use the same coordinate system as your existing processOSMData
            const x = (coord[0] - (tileX * this.tileManager.tileSize)) * 100000 + worldX;
            const z = (coord[1] - (tileZ * this.tileManager.tileSize)) * -100000 + worldZ;
            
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
                const tileX = worldX / (this.tileManager.tileSize * 100000);
                const tileZ = worldZ / (this.tileManager.tileSize * 100000);
                
                const x = (coord[0] - (tileX * this.tileManager.tileSize)) * 100000 + worldX;
                const z = (coord[1] - (tileZ * this.tileManager.tileSize)) * -100000 + worldZ;
                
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
```

## Patch 3: Correct the generateCityBlocks Method to Pass Tile Information

### Problem:
The city-block-foundation-generator.js needs access to the tile coordinates to calculate proper positions.

### Solution:
Update the generateCityBlocks method to pass tile information to the createBlockFoundation method:

```javascript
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
                // Pass tile information to createBlockFoundation for proper coordinate calculation
                const blockMesh = this.createBlockFoundationWithTileInfo(blockWithRoadsCutOut, worldX, worldZ, tileX, tileZ, tileSize);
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

// NEW: Method that includes tile information for coordinate calculation
createBlockFoundationWithTileInfo(martinezPolygon, worldX, worldZ, tileX, tileZ, tileSize) {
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
            // Use the same coordinate system as your existing processOSMData
            const x = (coord[0] - (tileX * tileSize)) * 100000 + worldX;
            const z = (coord[1] - (tileZ * tileSize)) * -100000 + worldZ;
            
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
                const x = (coord[0] - (tileX * tileSize)) * 100000 + worldX;
                const z = (coord[1] - (tileZ * tileSize)) * -100000 + worldZ;
                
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
```

## Patch 4: Handle Missing Building Creation Function Temporarily

### Problem:
The createBuildingMeshWithLOD function doesn't exist or isn't imported properly.

### Solution:
If the building creation function is not available, temporarily comment out the building creation until you resolve the import:

```javascript
// In the loadTileAsync method, temporarily replace:
/*
buildings.forEach(building => {
  const buildingMesh = createBuildingMeshWithLOD(building, 0, this.lodManager);
  if (buildingMesh) {
    // The building mesh should already be positioned correctly relative to the tile
    // since processOSMData uses the same coordinate calculation
    tileGroup.add(buildingMesh);
  }
});
*/

// With this temporary solution:
buildings.forEach(building => {
  try {
    // Try to create building mesh (replace with your actual function)
    const buildingMesh = createBuildingMeshWithLOD(building, 0, this.lodManager);
    if (buildingMesh) {
      tileGroup.add(buildingMesh);
    }
  } catch (e) {
    console.warn('Building creation failed, using basic representation:', e);
    // Create a basic building representation as fallback
    const basicGeometry = new THREE.BoxGeometry(10, building.height, 10);
    const basicMaterial = new THREE.MeshLambertMaterial({ color: 0x888888 });
    const basicMesh = new THREE.Mesh(basicGeometry, basicMaterial);
    basicMesh.position.set(building.center.x, building.height / 2, building.center.z);
    tileGroup.add(basicMesh);
  }
});
```

## Final Steps:

1. Update `tile-manager.js` with the import statements and fix the LODManager issue
2. Update `city-block-foundation-generator.js` with the corrected coordinate system
3. Update your Buildings.js import to provide the createBuildingMeshWithLOD function
4. Install the necessary dependencies if not already done:
```bash
npm install
```
5. Test the coordinate system using the test file before full deployment

These patches should resolve all the critical issues and allow the system to work properly with the correct coordinate alignment.