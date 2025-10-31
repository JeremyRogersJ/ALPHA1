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
            // FIXED: Use coordinate system matching real world north direction
            const shape = new THREE.Shape();
            
            exteriorRing.forEach((coord, i) => {
                const x = (coord[0] - (tileX * tileSize)) * 100000 + worldX;
                const z = (coord[1] - (tileZ * tileSize)) * 100000 + worldZ; // Remove negative for real north
                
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
                    // Same coordinate transformation as exterior ring (FIXED for real north)
                    const x = (coord[0] - (tileX * tileSize)) * 100000 + worldX;
                    const z = (coord[1] - (tileZ * tileSize)) * 100000 + worldZ; // Remove negative for real north
                    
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
    
    // Legacy method kept for compatibility - calls the new method with proper tile info
    createBlockFoundation(martinezPolygon, worldX, worldZ) {
        // For backward compatibility, calculate tile info from world coordinates
        const tileX = worldX / (this.tileManager.tileSize * 100000);
        const tileZ = worldZ / (this.tileManager.tileSize * 100000);
        const tileSize = this.tileManager.tileSize;
        
        return this.createBlockFoundationWithTileInfo(martinezPolygon, worldX, worldZ, tileX, tileZ, tileSize);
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