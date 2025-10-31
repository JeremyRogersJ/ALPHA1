import * as THREE from 'three';

class StoplightGenerator {
    constructor(scene) {
        this.scene = scene;
        this.stoplightGroup = new THREE.Group();
        this.stoplightGroup.name = 'stoplights';
        this.scene.add(this.stoplightGroup);
        
        this.stoplights = [];
        this.animationTime = 0;
    }
    
    generateStoplights(osmData, centerLat, centerLon) {
        // Find road intersections
        const intersections = this.findIntersections(osmData);
        
        // Create stoplights at major intersections
        intersections.forEach((intersection, index) => {
            const x = this.lonToX(intersection.lon, centerLon, centerLat);
            const z = this.latToZ(intersection.lat, centerLat);
            
            // Only add stoplights at major road intersections
            if (intersection.roadTypes.some(type => ['primary', 'secondary', 'motorway', 'trunk'].includes(type))) {
                this.createStoplightSet(x, z, intersection, index);
            }
        });
        
        return this.stoplights.length;
    }
    
    findIntersections(osmData) {
        const nodeMap = new Map(); // Track which nodes are used by which roads
        
        // Build a map of nodes to roads
        osmData.ways
            .filter(way => way.tags?.highway)
            .filter(way => !['footway', 'path', 'cycleway', 'steps'].includes(way.tags.highway))
            .forEach(way => {
                way.nodes.forEach(node => {
                    const key = `${node.lat.toFixed(6)},${node.lon.toFixed(6)}`;
                    if (!nodeMap.has(key)) {
                        nodeMap.set(key, {
                            lat: node.lat,
                            lon: node.lon,
                            roads: [],
                            roadTypes: []
                        });
                    }
                    nodeMap.get(key).roads.push(way.id);
                    nodeMap.get(key).roadTypes.push(way.tags.highway);
                });
            });
        
        // Find nodes that are intersections (used by multiple roads)
        const intersections = [];
        nodeMap.forEach((data, key) => {
            if (data.roads.length >= 2) { // At least 2 roads meet
                // Remove duplicates from roadTypes
                data.roadTypes = [...new Set(data.roadTypes)];
                intersections.push(data);
            }
        });
        
        return intersections;
    }
    
    createStoplightSet(x, z, intersection, index) {
        // Determine the number of stoplights based on roads meeting
        const numRoads = intersection.roads.length;
        
        // Create 4 stoplights (one for each direction at a typical intersection)
        const directions = [
            { angle: 0, offset: 8 },           // North
            { angle: Math.PI / 2, offset: 8 }, // East
            { angle: Math.PI, offset: 8 },     // South
            { angle: -Math.PI / 2, offset: 8 } // West
        ];
        
        directions.forEach((dir, i) => {
            const lightX = x + Math.sin(dir.angle) * dir.offset;
            const lightZ = z + Math.cos(dir.angle) * dir.offset;
            
            const stoplight = this.createStoplight(lightX, lightZ, dir.angle, index * 4 + i);
            this.stoplightGroup.add(stoplight.group);
            this.stoplights.push(stoplight);
        });
    }
    
    createStoplight(x, z, rotation, id) {
        const group = new THREE.Group();
        group.position.set(x, 0, z);
        group.rotation.y = rotation;
        
        // Pole
        const poleGeometry = new THREE.CylinderGeometry(0.15, 0.15, 5, 8);
        // Use MeshLambertMaterial to reduce shader complexity
        const poleMaterial = new THREE.MeshLambertMaterial({ color: 0x333333 });
        const pole = new THREE.Mesh(poleGeometry, poleMaterial);
        pole.position.y = 2.5;
        pole.castShadow = false; // Turned off
        group.add(pole);

        // Signal box
        const boxGeometry = new THREE.BoxGeometry(0.6, 1.5, 0.3);
        const boxMaterial = new THREE.MeshLambertMaterial({  color: 0x222222 });
        const box = new THREE.Mesh(boxGeometry, boxMaterial);
        box.position.set(0, 5.25, 0);
        box.castShadow = false; // Turned off
        group.add(box);
        
        // Create three lights: red, yellow, green
        const lights = [];
        const lightPositions = [
            { y: 5.75, color: 0xff0000, name: 'red' },    // Top - Red
            { y: 5.25, color: 0xffff00, name: 'yellow' }, // Middle - Yellow
            { y: 4.75, color: 0x00ff00, name: 'green' }   // Bottom - Green
        ];
        
        lightPositions.forEach(({ y, color, name }) => {
            // Light housing (black ring)
            const housingGeometry = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16);
            const housingMaterial = new THREE.MeshLambertMaterial({
                color: 0x111111
            });
            const housing = new THREE.Mesh(housingGeometry, housingMaterial);
            housing.rotation.x = Math.PI / 2;
            housing.position.set(0, y, 0.16);
            group.add(housing);
            
            // Light bulb (emissive) - use MeshBasicMaterial for emissive without complexity
            const lightGeometry = new THREE.CircleGeometry(0.15, 16);
            const lightMaterial = new THREE.MeshBasicMaterial({
                color: color,
                transparent: true,
                opacity: 0.2
            });
            const light = new THREE.Mesh(lightGeometry, lightMaterial);
            light.position.set(0, y, 0.17);
            group.add(light);
            
            // Point light for glow effect - turned off
            const pointLight = new THREE.PointLight(color, 0, 5);
            pointLight.position.set(0, y, 0.5);
            pointLight.intensity = 0; // Turned off
            group.add(pointLight);
            
            
        });
        
        // Visor (shade on top)
        const visorGeometry = new THREE.CylinderGeometry(0.35, 0.4, 0.15, 8);
        const visorMaterial = new THREE.MeshLambertMaterial({
            color: 0x1a1a1a
        });
        const visor = new THREE.Mesh(visorGeometry, visorMaterial);
        visor.position.set(0, 6.1, 0);
        group.add(visor);
        
        return {
            group: group,
            lights: lights,
            id: id,
            currentState: 'green', // Start with green
            timer: Math.random() * 10 // Random initial offset
        };
    }
    
    // Update stoplight states (call this in animation loop)
    update(deltaTime) {
        this.animationTime += deltaTime;
        
        this.stoplights.forEach(stoplight => {
            stoplight.timer += deltaTime;
            
            // Traffic light cycle: Green (5s) -> Yellow (1.5s) -> Red (5s) -> repeat
            const cycleTime = 11.5; // Total cycle time
            const phase = stoplight.timer % cycleTime;
            
            let newState;
            if (phase < 5) {
                newState = 'green';
            } else if (phase < 6.5) {
                newState = 'yellow';
            } else {
                newState = 'red';
            }
            
            // Only update if state changed
            if (newState !== stoplight.currentState) {
                stoplight.currentState = newState;
                this.updateLightState(stoplight);
            }
        });
    }
    
    updateLightState(stoplight) {
        stoplight.lights.forEach(light => {
            const isActive = light.name === stoplight.currentState;
            
            if (isActive) {
                // Turn on - brighten the color
                light.mesh.material.color.setHex(light.baseColor);
                light.mesh.material.opacity = 1.0;
                light.pointLight.intensity = 3.0;
            } else {
                // Turn off (dim)
                light.mesh.material.color.setHex(light.baseColor);
                light.mesh.material.opacity = 0.2;
                light.pointLight.intensity = 0;
            }
        });
    }
    
    lonToX(lon, centerLon, centerLat) {
    // We need bounds, not center! Pass bounds to the generator
    // For now, calculate an approximate bounds
    const halfSize = 0.01; // Approximate
    const bounds = {
        minLat: centerLat - halfSize / 110,
        maxLat: centerLat + halfSize / 110,
        minLon: centerLon - halfSize / (110 * Math.cos(centerLat * Math.PI / 180)),
        maxLon: centerLon + halfSize / (110 * Math.cos(centerLat * Math.PI / 180))
    };
    
    const lonRange = bounds.maxLon - bounds.minLon;
    const normalized = (lon - bounds.minLon) / lonRange;
    return (normalized - 0.5) * 1000;
}

latToZ(lat, centerLat) {
    const halfSize = 0.01;
    const bounds = {
        minLat: centerLat - halfSize / 110,
        maxLat: centerLat + halfSize / 110
    };
    
    const latRange = bounds.maxLat - bounds.minLat;
    const normalized = (lat - bounds.minLat) / latRange;
    return (normalized - 0.5) * 1000;
}
    
    setVisible(visible) {
        this.stoplightGroup.visible = visible;
    }
    
    // Cleanup
    dispose() {
        this.stoplightGroup.traverse((object) => {
            if (object.geometry) object.geometry.dispose();
            if (object.material) {
                if (Array.isArray(object.material)) {
                    object.material.forEach(mat => mat.dispose());
                } else {
                    object.material.dispose();
                }
            }
        });
        this.scene.remove(this.stoplightGroup);
    }
}

export default StoplightGenerator;