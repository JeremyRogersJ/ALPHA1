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
    }
    
    generateCityBlocks(osmData, bounds) {
        this.bounds = bounds;
        
        console.log('🏗️ Generating city blocks for area:', bounds);
        
        // Step 1: Find all closed road loops (potential block boundaries)
        const blockBoundaries = this.findBlockBoundaries(osmData, bounds);
        console.log(`📦 Found ${blockBoundaries.length} potential city blocks`);
        
        // Step 2: For each block, subtract the road areas to create sidewalks
        blockBoundaries.forEach((blockPoly, index) => {
            try {
                const blockWithRoadsCutOut = this.cutOutRoads(blockPoly, osmData);
                if (blockWithRoadsCutOut && blockWithRoadsCutOut.length > 0) {
                    this.createBlockFoundation(blockWithRoadsCutOut, index);
                }
            } catch (error) {
                console.warn(`Failed to process block ${index}:`, error);
            }
        });
        
        console.log(`✅ Created ${this.cityBlocks.length} city blocks with sidewalks`);
        return this.cityBlocks.length;
    }
    
    findBlockBoundaries(osmData, bounds) {
        const blocks = [];
        const gridSize = 0.003; // ~300m blocks for more realistic city scale
        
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
        
        // Get all roads that might affect this block
        const roads = osmData.ways ? osmData.ways.filter(way => way.tags?.highway) : [];
        
        roads.forEach(way => {
            try {
                // Skip pedestrian paths - we want those on the sidewalk
                const skipTypes = ['footway', 'path', 'cycleway', 'steps', 'pedestrian'];
                if (skipTypes.includes(way.tags.highway)) {
                    return;
                }
                
                // Get road width based on type
                const roadWidth = this.getRoadWidth(way.tags.highway, way.tags.lanes);
                
                // Convert road nodes to coordinates
                const roadCoords = way.nodes.map(node => [node.lon, node.lat]);
                
                if (roadCoords.length < 2) return;
                
                // Create a buffered polygon around the road centerline
                const roadLineString = lineString(roadCoords);
                
                // Buffer in meters, converted to degrees (rough approximation)
                // 1 degree latitude ≈ 111km, so 1m ≈ 0.000009 degrees
                const bufferInDegrees = (roadWidth / 2) * 0.000009;
                const buffered = buffer(roadLineString, bufferInDegrees, { units: 'degrees' });
                
                if (!buffered || !buffered.geometry) return;
                
                // Convert GeoJSON to martinez format
                const roadPolygon = this.geojsonToMartinez(buffered.geometry);
                
                // Subtract road from block
                try {
                    const newResult = martinez.diff(resultPolygon, roadPolygon);
                    if (newResult && newResult.length > 0) {
                        resultPolygon = newResult;
                    }
                } catch (diffError) {
                    // Continue with current result if diff fails
                    console.debug('Martinez diff failed for road:', way.tags.highway);
                }
            } catch (roadError) {
                console.debug('Failed to process road:', roadError);
            }
        });
        
        return resultPolygon;
    }
    
    getRoadWidth(highwayType, lanes) {
        const laneWidth = 3.5; // meters per lane
        
        const widthMap = {
            motorway: lanes ? parseFloat(lanes) * laneWidth : 14,
            trunk: lanes ? parseFloat(lanes) * laneWidth : 12,
            primary: lanes ? parseFloat(lanes) * laneWidth : 10,
            secondary: lanes ? parseFloat(lanes) * laneWidth : 8,
            tertiary: lanes ? parseFloat(lanes) * laneWidth : 7,
            residential: lanes ? parseFloat(lanes) * laneWidth : 6,
            living_street: 5,
            service: 4,
            unclassified: 6,
            road: 6 // Generic road type
        };
        
        return widthMap[highwayType] || 6;
    }
    
    geojsonToMartinez(geojson) {
        if (geojson.type === 'Polygon') {
            return geojson.coordinates;
        } else if (geojson.type === 'MultiPolygon') {
            // For MultiPolygon, return the first polygon
            return geojson.coordinates[0];
        }
        
        return [[[]]];
    }
    
    createBlockFoundation(martinezPolygon, index) {
        // Martinez result can be a MultiPolygon: [polygon1, polygon2, ...]
        // Each polygon is: [[exterior ring], [hole1], [hole2], ...]
        
        if (!martinezPolygon || martinezPolygon.length === 0) return;
        
        // Process each polygon in the result
        martinezPolygon.forEach((polygon, polyIndex) => {
            try {
                const exteriorRing = polygon[0];
                const holes = polygon.slice(1);
                
                if (!exteriorRing || exteriorRing.length < 3) return;
                
                // Foundation/sidewalk height
                const foundationHeight = 0.15; // 15cm curb height
                
                // Create THREE.js shape from exterior ring
                const shape = new THREE.Shape();
                
                exteriorRing.forEach((coord, i) => {
                    const x = this.lonToX(coord[0]);
                    const z = this.latToZ(coord[1]);
                    
                    if (i === 0) {
                        shape.moveTo(x, z);
                    } else {
                        shape.lineTo(x, z);
                    }
                });
                
                // Add holes (cutouts for buildings, parks, etc.)
                holes.forEach(holeCoords => {
                    const holePath = new THREE.Path();
                    holeCoords.forEach((coord, i) => {
                        const x = this.lonToX(coord[0]);
                        const z = this.latToZ(coord[1]);
                        
                        if (i === 0) {
                            holePath.moveTo(x, z);
                        } else {
                            holePath.lineTo(x, z);
                        }
                    });
                    shape.holes.push(holePath);
                });
                
                // Extrude the sidewalk
                const extrudeSettings = {
                    depth: foundationHeight,
                    bevelEnabled: true,
                    bevelThickness: 0.02,
                    bevelSize: 0.02,
                    bevelSegments: 1
                };
                
                const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
                geometry.rotateX(-Math.PI / 2);
                
                // Sidewalk material - light gray concrete
                const hue = 0.0;
                const saturation = 0.0;
                const lightness = 0.75 + Math.random() * 0.05; // Slight variation
                
                const material = new THREE.MeshLambertMaterial({
                    color: new THREE.Color().setHSL(hue, saturation, lightness)
                });
                
                const mesh = new THREE.Mesh(geometry, material);
                mesh.position.y = 0.01; // Slightly above ground
                mesh.receiveShadow = true;
                mesh.castShadow = false; // Sidewalks don't cast shadows
                mesh.name = `block_${index}_${polyIndex}`;
                
                this.blockGroup.add(mesh);
                
                // Calculate area
                const area = this.calculatePolygonArea(exteriorRing);
                
                this.cityBlocks.push({
                    mesh: mesh,
                    polygon: exteriorRing,
                    area: area,
                    index: index
                });
                
            } catch (error) {
                console.warn(`Failed to create foundation for polygon ${polyIndex}:`, error);
            }
        });
    }
    
    calculatePolygonArea(ring) {
        let area = 0;
        for (let i = 0; i < ring.length - 1; i++) {
            const xi = this.lonToX(ring[i][0]);
            const zi = this.latToZ(ring[i][1]);
            const xj = this.lonToX(ring[i + 1][0]);
            const zj = this.latToZ(ring[i + 1][1]);
            area += xi * zj - xj * zi;
        }
        return Math.abs(area / 2);
    }
    
    lonToX(lon) {
        if (!this.bounds) {
            // If bounds aren't set, use a simple conversion relative to 0 (will be off-center)
            console.warn('Bounds not set, using simple conversion');
            return lon * 100000;
        }
        const lonRange = this.bounds.maxLon - this.bounds.minLon;
        const normalizedX = (lon - this.bounds.minLon) / lonRange;
        return (normalizedX - 0.5) * 2000; // Map to 2000 units wide
    }
    
    latToZ(lat) {
        if (!this.bounds) {
            // If bounds aren't set, use a simple conversion relative to 0 (will be off-center)
            console.warn('Bounds not set, using simple conversion');
            return lat * 100000; // FIXED: Remove negative for real north orientation
        }
        const latRange = this.bounds.maxLat - this.bounds.minLat;
        const normalizedZ = (lat - this.bounds.minLat) / latRange;
        return (normalizedZ - 0.5) * 2000; // Map to 2000 units deep (FIXED: no inversion for real north)
    }
    
    getTotalArea() {
        return this.cityBlocks.reduce((sum, block) => sum + block.area, 0);
    }
    
    setVisible(visible) {
        this.blockGroup.visible = visible;
    }
    
    dispose() {
        // Clean up all geometries and materials
        this.blockGroup.traverse((child) => {
            if (child.isMesh) {
                if (child.geometry) child.geometry.dispose();
                if (child.material) {
                    if (Array.isArray(child.material)) {
                        child.material.forEach(mat => mat.dispose());
                    } else {
                        child.material.dispose();
                    }
                }
            }
        });
        
        // Clear the group
        this.blockGroup.clear();
        
        // Clear blocks array
        this.cityBlocks = [];
        this.blockMeshes = []; // Array for frustum culling
    }
    
    // Get blocks that contain a specific point
    getBlockAtPosition(x, z) {
        for (const block of this.cityBlocks) {
            if (this.pointInPolygon([x, z], block.polygon)) {
                return block;
            }
        }
        return null;
    }
    
    // Get all blocks in a format suitable for navigation/minimap
    getBlocksForNavigation() {
        return this.cityBlocks;
    }
    
    // Get all block meshes for frustum culling
    getBlockMeshes() {
        return this.blockMeshes;
    }
    
    // Check if a point is inside a polygon
    pointInPolygon(point, polygon) {
        const x = point[0], y = point[1];
        let inside = false;
        
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const xi = this.lonToX(polygon[i][0]);
            const yi = this.latToZ(polygon[i][1]);
            const xj = this.lonToX(polygon[j][0]);
            const yj = this.latToZ(polygon[j][1]);
            
            const intersect = ((yi > y) !== (yj > y)) &&
                (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
            
            if (intersect) inside = !inside;
        }
        
        return inside;
    }
}

export default CityBlockFoundationGenerator;