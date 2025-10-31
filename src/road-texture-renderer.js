import * as THREE from 'three';

class RoadTextureRenderer {
    constructor(width = 2048, height = 2048, bounds) {
        this.width = width;
        this.height = height;
        this.bounds = bounds; // { minLat, maxLat, minLon, maxLon }
        
        // Create offscreen canvas for drawing roads
        this.canvas = document.createElement('canvas');
        this.canvas.width = width;
        this.canvas.height = height;
        this.ctx = this.canvas.getContext('2d');
        
        // Create texture from canvas
        this.texture = new THREE.CanvasTexture(this.canvas);
        this.texture.minFilter = THREE.LinearMipMapLinearFilter;
        this.texture.magFilter = THREE.LinearFilter;
        
        this.clear();
    }
    
    clear() {
        // Match cityblock-vite's ground color
        this.ctx.fillStyle = '#C19A6B'; // Sandy brown ground color
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Add subtle texture
        this.addGroundTexture();
    }
    
    addGroundTexture() {
        // Add dirt/grass texture pattern
        for (let i = 0; i < 5000; i++) {
            const x = Math.random() * this.width;
            const y = Math.random() * this.height;
            const size = Math.random() * 3;
            const opacity = Math.random() * 0.05;
            
            this.ctx.fillStyle = `rgba(139, 115, 85, ${opacity})`; // Darker brown spots
            this.ctx.fillRect(x, y, size, size);
        }
    }
    
    // Convert lat/lon to texture coordinates
    latLonToTexture(lat, lon) {
        const x = (lon - this.bounds.minLon) / (this.bounds.maxLon - this.bounds.minLon) * this.width;
        const y = (1 - (lat - this.bounds.minLat) / (this.bounds.maxLat - this.bounds.minLat)) * this.height;
        return { x, y };
    }
    
    drawRoads(osmData) {
        // Validate input
        if (!osmData || !osmData.ways || !Array.isArray(osmData.ways)) {
            console.warn('Invalid OSM data for road rendering');
            return;
        }
        
        const roadStyles = {
            motorway: { width: 18, color: '#505050', outline: '#303030' },
            trunk: { width: 16, color: '#505050', outline: '#303030' },
            primary: { width: 14, color: '#585858', outline: '#383838' },
            secondary: { width: 12, color: '#585858', outline: '#383838' },
            tertiary: { width: 10, color: '#606060', outline: '#404040' },
            residential: { width: 8, color: '#686868', outline: '#484848' },
            service: { width: 6, color: '#707070', outline: '#505050' }
        };
        
        // Draw main road surfaces (only pass needed with simplified styles)
        osmData.ways.forEach(way => {
            if (!way.tags?.highway) return;
            
            const style = roadStyles[way.tags.highway];
            if (!style) return; // Skip roads not in our style list
            
            this.drawRoadSegment(way.nodes, style.width, style.color, []);
        });
        
        // Store road data for navigation/minimap
        this.storeRoadDataForNavigation(osmData);
        
        // Update texture
        this.texture.needsUpdate = true;
    }
    
    // Get roads data for navigation/minimap
    getRoadsForNavigation() {
        // This method would need to return processed road data in a format
        // suitable for the navigation system. Since we're rendering to texture,
        // we'd need to store the road data separately.
        // For now, return empty array since roads are in texture format
        return [];
    }
    
    // Alternative method to keep road data accessible
    storeRoadDataForNavigation(osmData) {
        // Store simplified road data for navigation use
        this.navigationRoads = [];
        
        if (!osmData || !osmData.ways || !Array.isArray(osmData.ways)) {
            return;
        }
        
        osmData.ways.forEach(way => {
            if (way.tags?.highway) {
                // Convert nodes to world coordinates for navigation
                const roadPoints = [];
                way.nodes.forEach(node => {
                    // Convert lat/lon to world coordinates using same approach as other systems
                    const x = (node.lon - ((this.bounds.minLon + this.bounds.maxLon) / 2)) * 100000;
                    const z = (node.lat - ((this.bounds.minLat + this.bounds.maxLat) / 2)) * 100000;
                    roadPoints.push({ x, z, lat: node.lat, lon: node.lon });
                });
                
                this.navigationRoads.push({
                    id: way.id,
                    type: way.tags.highway,
                    points: roadPoints,
                    tags: way.tags
                });
            }
        });
    }
    
    // Get stored navigation roads
    getNavigationRoads() {
        return this.navigationRoads || [];
    }
    
    drawRoadSegment(nodes, width, color, dashPattern) {
        if (!nodes || nodes.length < 2) return;
        
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = width;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        
        if (dashPattern && dashPattern.length > 0) {
            this.ctx.setLineDash(dashPattern);
        } else {
            this.ctx.setLineDash([]);
        }
        
        this.ctx.beginPath();
        nodes.forEach((node, i) => {
            const pos = this.latLonToTexture(node.lat, node.lon);
            if (i === 0) {
                this.ctx.moveTo(pos.x, pos.y);
            } else {
                this.ctx.lineTo(pos.x, pos.y);
            }
        });
        this.ctx.stroke();
        
        this.ctx.setLineDash([]); // Reset dash
    }
    
    drawRoadMarkings(osmData, roadStyles) {
        // Draw lane markings for roads
        osmData.ways.forEach(way => {
            if (!way.tags?.highway) return;
            
            const style = roadStyles[way.tags.highway];
            if (!style || !style.markings) return;
            
            const lanes = parseInt(way.tags.lanes) || 2;
            
            // Draw center line
            if (style.markings === 'solid') {
                this.ctx.strokeStyle = '#ffcc00';
                this.ctx.lineWidth = 2;
                this.ctx.setLineDash([]);
            } else if (style.markings === 'dashed') {
                this.ctx.strokeStyle = '#ffffff';
                this.ctx.lineWidth = 2;
                this.ctx.setLineDash([20, 10]);
            }
            
            this.ctx.beginPath();
            way.nodes.forEach((node, i) => {
                const pos = this.latLonToTexture(node.lat, node.lon);
                if (i === 0) {
                    this.ctx.moveTo(pos.x, pos.y);
                } else {
                    this.ctx.lineTo(pos.x, pos.y);
                }
            });
            this.ctx.stroke();
            
            // Draw edge lines for major roads
            if (['motorway', 'trunk', 'primary'].includes(way.tags.highway)) {
                this.ctx.strokeStyle = '#ffffff';
                this.ctx.lineWidth = 1;
                this.ctx.setLineDash([]);
                
                // This is simplified - in reality you'd offset perpendicular to road direction
                // For now, just drawing the center line is sufficient
            }
        });
        
        this.ctx.setLineDash([]);
    }
    
    drawCrosswalks(osmData) {
        // Find intersections (simplified - where roads meet)
        const intersections = this.findIntersections(osmData);
        
        this.ctx.fillStyle = '#ffffff';
        
        intersections.forEach(intersection => {
            const pos = this.latLonToTexture(intersection.lat, intersection.lon);
            
            // Draw zebra crossing pattern
            for (let i = -4; i <= 4; i++) {
                if (i % 2 === 0) {
                    this.ctx.fillRect(pos.x - 20, pos.y + i * 4, 40, 3);
                }
            }
        });
        
        this.texture.needsUpdate = true;
    }
    
    findIntersections(osmData) {
        const intersections = [];
        const nodeCount = {};
        
        // Count how many ways use each node
        osmData.ways.forEach(way => {
            if (!way.tags?.highway) return;
            
            way.nodes.forEach(node => {
                const key = `${node.lat},${node.lon}`;
                nodeCount[key] = (nodeCount[key] || 0) + 1;
                
                // If a node is used by multiple ways, it's likely an intersection
                if (nodeCount[key] === 2) {
                    intersections.push({
                        lat: node.lat,
                        lon: node.lon
                    });
                }
            });
        });
        
        return intersections;
    }
    
    createGroundMesh(size = 2000, centerLat, centerLon) {
        const geometry = new THREE.PlaneGeometry(size, size, 1, 1);
        
        // Create material with the road texture
        const material = new THREE.MeshLambertMaterial({
            map: this.texture,
            side: THREE.DoubleSide
        });
        
        const ground = new THREE.Mesh(geometry, material);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        ground.name = 'road-textured-ground';
        
        return ground;
    }
    
    // Add parking lots
    drawParkingLots(parkingAreas) {
        this.ctx.fillStyle = '#2f2f2f';
        this.ctx.strokeStyle = '#ffffff';
        this.ctx.lineWidth = 1;
        
        parkingAreas.forEach(area => {
            const topLeft = this.latLonToTexture(area.maxLat, area.minLon);
            const bottomRight = this.latLonToTexture(area.minLat, area.maxLon);
            
            const width = bottomRight.x - topLeft.x;
            const height = bottomRight.y - topLeft.y;
            
            // Draw parking area
            this.ctx.fillRect(topLeft.x, topLeft.y, width, height);
            
            // Draw parking lines
            const spotWidth = width / 10;
            for (let i = 0; i <= 10; i++) {
                const x = topLeft.x + i * spotWidth;
                this.ctx.beginPath();
                this.ctx.moveTo(x, topLeft.y);
                this.ctx.lineTo(x, bottomRight.y);
                this.ctx.stroke();
            }
        });
        
        this.texture.needsUpdate = true;
    }
    
    // Get the canvas for debugging or display
    getCanvas() {
        return this.canvas;
    }
    
    // Export as image
    exportAsImage() {
        return this.canvas.toDataURL('image/png');
    }
}

export default RoadTextureRenderer;