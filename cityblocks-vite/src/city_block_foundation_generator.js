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
         this.bounds = null; // ADD THIS LINE
    }
    
    generateCityBlocks(osmData, bounds) {
        this.bounds = bounds;
        
        // Step 1: Find all closed road loops (potential block boundaries)
        const blockBoundaries = this.findBlockBoundaries(osmData, bounds);
        
        // Step 2: For each block, subtract the road areas
        blockBoundaries.forEach((blockPoly, index) => {
            const blockWithRoadsCutOut = this.cutOutRoads(blockPoly, osmData);
            if (blockWithRoadsCutOut) {
                this.createBlockFoundation(blockWithRoadsCutOut, index);
            }
        });
        
        return this.cityBlocks.length;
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
        // Martinez format: [[[exterior ring]], [[hole1]], [[hole2]], ...]
        let resultPolygon = [[blockPolygon]];
        
        // Get all roads that intersect this block
        const roads = osmData.ways.filter(way => way.tags?.highway);
        
        roads.forEach(way => {
            // Skip pedestrian paths
            if (['footway', 'path', 'cycleway', 'steps'].includes(way.tags.highway)) {
                return;
            }
            
            // Get road width based on type
            const roadWidth = this.getRoadWidth(way.tags.highway, way.tags.lanes);
            
            // Convert road nodes to coordinates
            const roadCoords = way.nodes.map(node => [node.lon, node.lat]);
            
            if (roadCoords.length < 2) return;
            
            // Create a buffered polygon around the road centerline
            const roadLineString = lineString(roadCoords);
            const buffered = buffer(roadLineString, roadWidth / 2, { units: 'meters' });
            
            if (!buffered || !buffered.geometry) return;
            
            // Convert GeoJSON to martinez format
            const roadPolygon = this.geojsonToMartinez(buffered.geometry);
            
            // Subtract road from block
            try {
                resultPolygon = martinez.diff(resultPolygon, roadPolygon);
            } catch (e) {
                console.warn('Martinez diff failed:', e);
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
        // GeoJSON Polygon: { type: 'Polygon', coordinates: [[[lon, lat], ...]] }
        // Martinez format: [[[lon, lat], ...]]
        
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
            const exteriorRing = polygon[0];
            const holes = polygon.slice(1);
            
            if (!exteriorRing || exteriorRing.length < 3) return;
            
            const foundationHeight = 0.20;
            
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
            
            // Add holes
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
            
            // Extrude
            const extrudeSettings = {
                depth: foundationHeight,
                bevelEnabled: true,
                bevelThickness: 0.05,
                bevelSize: 0.05,
                bevelSegments: 2
            };
            
            const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
            geometry.rotateX(-Math.PI / 2);
            
            const hue = 0.0;
            const saturation = 0.0;
            const lightness = 0.65 + Math.random() * 0.1;
            
            // Use MeshLambertMaterial to reduce shader complexity
            const material = new THREE.MeshLambertMaterial({
                color: new THREE.Color().setHSL(hue, saturation, lightness)
            });
            
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.y = 0.01;
            mesh.receiveShadow = true;
            mesh.castShadow = true;
            mesh.name = `block_${index}_${polyIndex}`;
            
            this.blockGroup.add(mesh);
            
            // Calculate area
            const area = this.calculateMartinezPolygonArea(exteriorRing);
            
            this.cityBlocks.push({
                mesh: mesh,
                polygon: exteriorRing,
                area: area
            });
        });
    }
    
    calculateMartinezPolygonArea(ring) {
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
    const lonRange = this.bounds.maxLon - this.bounds.minLon;
    const normalizedX = (lon - this.bounds.minLon) / lonRange;
    // Map to Z axis instead (swap X and Z)
    return (normalizedX - 0.5) * 1000;
}

latToZ(lat) {
    const latRange = this.bounds.maxLat - this.bounds.minLat;
    const normalizedZ = (lat - this.bounds.minLat) / latRange;
    // Map to X axis instead (swap X and Z) and flip
    return (normalizedZ - 0.5) * 1000;
}
    
    
    
    getTotalArea() {
        return this.cityBlocks.reduce((sum, block) => sum + block.area, 0);
    }
    
    setVisible(visible) {
        this.blockGroup.visible = visible;
    }
}

export default CityBlockFoundationGenerator;