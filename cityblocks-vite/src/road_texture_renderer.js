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
        this.ctx.fillStyle = '#6A6B5F'; // Dark asphalt color
        this.ctx.fillRect(0, 0, this.width, this.height);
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
            console.warn('Invalid OSM data for road rendering, using default ground texture');
            return;
        }
        
        const roadStyles = {
            motorway: { width: 24, color: '#e892a2', outline: '#dc2a67', dashPattern: [] },
            trunk: { width: 20, color: '#f9b29c', outline: '#e15915', dashPattern: [] },
            primary: { width: 18, color: '#302b25', outline: '#a06b00', dashPattern: [10, 5] },
            secondary: { width: 18, color: '#f7fabf', outline: '#707d05', dashPattern: [] },
            tertiary: { width: 18, color: '#3a3030', outline: '#8f8f8f', dashPattern: [] },
            residential: { width: 8, color: '#3a3030', outline: '#8f8f8f', dashPattern: [] },
            service: { width: 6, color: '#3a3030', outline: '#8f8f8f', dashPattern: [] },
            footway: { width: 6, color: '#fa8072', outline: null, dashPattern: [1, 1] },
            cycleway: { width: 4, color: '#00ffff', outline: null, dashPattern: [5, 5] },
            path: { width: 3, color: '#brown', outline: null, dashPattern: [4, 4] }
        };
        
        // First pass: draw outlines/shadows
        osmData.ways.forEach(way => {
            if (!way.tags?.highway) return;
            
            const style = roadStyles[way.tags.highway] || roadStyles.residential;
            if (style.outline) {
                this.drawRoadSegment(way.nodes, style.width + 2, style.outline, []);
            }
        });
        
        // Second pass: draw roads
        osmData.ways.forEach(way => {
            if (!way.tags?.highway) return;
            
            const style = roadStyles[way.tags.highway] || roadStyles.residential;
            this.drawRoadSegment(way.nodes, style.width, style.color, style.dashPattern);
        });
        
        // Third pass: draw road markings
        this.drawRoadMarkings(osmData);
        
        // Update texture
        this.texture.needsUpdate = true;
    }
    
    drawRoadSegment(nodes, width, color, dashPattern) {
        if (nodes.length < 2) return;
        
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = width;
        this.ctx.lineCap = 'round';
        this.ctx.lineJoin = 'round';
        
        if (dashPattern.length > 0) {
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
    }
    
    drawRoadMarkings(osmData) {
        // Draw lane markings for major roads
        osmData.ways.forEach(way => {
            if (!way.tags?.highway) return;
            
            const isMajorRoad = ['motorway', 'trunk', 'primary', 'secondary'].includes(way.tags.highway);
            if (!isMajorRoad) return;
            
            const lanes = parseInt(way.tags.lanes) || 2;
            if (lanes <= 1) return;
            
            // Draw center line
            this.ctx.strokeStyle = '#ffff00';
            this.ctx.lineWidth = 1;
            this.ctx.setLineDash([10, 10]);
            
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
        });
        
        this.ctx.setLineDash([]);
    }
    
    // Draw crosswalks at intersections
    drawCrosswalks(intersections) {
        this.ctx.fillStyle = '#ffffff';
        
        intersections.forEach(intersection => {
            const pos = this.latLonToTexture(intersection.lat, intersection.lon);
            
            // Draw zebra crossing pattern
            for (let i = -3; i <= 3; i++) {
                if (i % 2 === 0) {
                    this.ctx.fillRect(pos.x - 15, pos.y + i * 3, 30, 2);
                }
            }
        });
        
        this.texture.needsUpdate = true;
    }
    
    // In RoadTextureRenderer
createGroundMesh(size = 1000, centerLat, centerLon) {
    const geometry = new THREE.PlaneGeometry(size, size);
    // Use MeshLambertMaterial instead to reduce shader complexity
    const material = new THREE.MeshLambertMaterial({
        map: this.texture
    });
    
    const ground = new THREE.Mesh(geometry, material);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    
    return ground;
}
    
    // Add detail textures for realism
    addDetailTexture(normalMapPath, roughnessMapPath) {
        const textureLoader = new THREE.TextureLoader();
        
        if (normalMapPath) {
            textureLoader.load(normalMapPath, (normalMap) => {
                this.normalMap = normalMap;
                this.normalMap.wrapS = this.normalMap.wrapT = THREE.RepeatWrapping;
                this.normalMap.repeat.set(10, 10);
            });
        }
        
        if (roughnessMapPath) {
            textureLoader.load(roughnessMapPath, (roughnessMap) => {
                this.roughnessMap = roughnessMap;
                this.roughnessMap.wrapS = this.roughnessMap.wrapT = THREE.RepeatWrapping;
                this.roughnessMap.repeat.set(10, 10);
            });
        }
    }
}

export default RoadTextureRenderer;