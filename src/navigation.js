// navigation.js - Compass and mini-map system for 3D city visualization

function createNavigationSystem(scene, camera, character) {
    const navigationSystem = {
        // State
        isActive: true,
        
        // Compass elements
        compass: {
            container: null,
            needle: null,
            labels: null
        },
        
        // Mini-map elements
        miniMap: {
            container: null,
            canvas: null,
            ctx: null,
            playerMarker: null,
            buildings: [],
            scale: 0.15, // Increased scale factor for better visibility
            size: 250,  // Increased size of the mini-map in pixels
            updateInterval: 0.1, // Update every 100ms
            lastUpdate: 0
        },
        
        // Initialize the navigation system
        init: function() {
            this.createCompassMiniMap(); // Create unified compass-minimap display
            return this;
        },
        
        // Create the unified compass-minimap UI (repositioned to bottom left for better accessibility)
        createCompassMiniMap: function() {
            // Create unified navigation container that combines both compass and minimap
            this.compass.container = document.createElement('div');
            this.compass.container.style.cssText = `
                position: fixed;
                bottom: 20px;
                left: 20px;
                width: ${this.miniMap.size}px;
                height: ${this.miniMap.size}px;
                background: rgba(0, 0, 0, 0.8);
                border-radius: 50%;
                border: 3px solid #ffffff;
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 1000;
                overflow: hidden;
            `;
            
            // Create canvas for the combined mini-map (same as before but integrated)
            this.miniMap.canvas = document.createElement('canvas');
            this.miniMap.canvas.width = this.miniMap.size;
            this.miniMap.canvas.height = this.miniMap.size;
            this.miniMap.canvas.style.cssText = `
                border-radius: 50%;
                position: absolute;
                top: 0;
                left: 0;
            `;
            this.miniMap.ctx = this.miniMap.canvas.getContext('2d');
            
            // Create compass labels overlay (positioned over the minimap)
            this.compass.labels = document.createElement('div');
            this.compass.labels.style.cssText = `
                position: absolute;
                width: 100%;
                height: 100%;
                pointer-events: none;
                z-index: 2;
            `;
            
            // Add N, S, E, W labels positioned around the circular border
            const directions = [
                { text: 'N', top: '8px', left: '50%', transform: 'translateX(-50%)' },
                { text: 'S', bottom: '8px', left: '50%', transform: 'translateX(-50%)' },
                { text: 'E', right: '8px', top: '50%', transform: 'translateY(-50%)' },
                { text: 'W', left: '8px', top: '50%', transform: 'translateY(-50%)' }
            ];
            
            directions.forEach(dir => {
                const label = document.createElement('div');
                label.textContent = dir.text;
                label.style.cssText = `
                    position: absolute;
                    color: white;
                    font-family: Arial, sans-serif;
                    font-weight: bold;
                    font-size: 16px;
                    text-shadow: 2px 2px 4px rgba(0,0,0,0.8);
                    ${dir.top ? `top: ${dir.top};` : ''}
                    ${dir.bottom ? `bottom: ${dir.bottom};` : ''}
                    ${dir.left ? `left: ${dir.left};` : ''}
                    ${dir.right ? `right: ${dir.right};` : ''}
                    transform: ${dir.transform};
                `;
                this.compass.labels.appendChild(label);
            });
            
            // Create compass needle overlay (shows current facing direction with red arrow)
            this.compass.needle = document.createElement('div');
            this.compass.needle.style.cssText = `
                position: absolute;
                width: 0;
                height: 0;
                transform-origin: bottom center;
                bottom: 50%;
                left: 50%;
                margin-left: 0px;
                z-index: 3;
            `;
            
            // Create the red arrow using borders
            const arrow = document.createElement('div');
            arrow.style.cssText = `
                position: absolute;
                width: 0;
                height: 0;
                border-style: solid;
                border-width: 0 8px 30px 8px;
                border-color: transparent transparent #ff0000 transparent;
                bottom: 0;
                left: -8px;
                filter: drop-shadow(0 0 3px rgba(255, 0, 0, 0.8));
            `;
            this.compass.needle.appendChild(arrow);
            
            // Add a small red dot at the center
            const centerDot = document.createElement('div');
            centerDot.style.cssText = `
                position: absolute;
                width: 8px;
                height: 8px;
                background: #ff0000;
                border-radius: 50%;
                bottom: -4px;
                left: -4px;
                box-shadow: 0 0 4px rgba(255, 0, 0, 0.8);
            `;
            this.compass.needle.appendChild(centerDot);
            
            // Assemble the unified navigation display
            this.compass.container.appendChild(this.miniMap.canvas);
            this.compass.container.appendChild(this.compass.labels);
            this.compass.container.appendChild(this.compass.needle);
            document.body.appendChild(this.compass.container);
        },
        
        // Update compass direction
        updateCompass: function() {
            if (!this.isActive || !this.compass.needle) return;
            
            // Get camera's forward direction
            const direction = new THREE.Vector3(0, 0, -1);
            direction.applyQuaternion(camera.quaternion);
            
            // Calculate angle from north (negative Z axis in Three.js)
            const angle = Math.atan2(direction.x, direction.z);
            
            // Update needle rotation (add 180 degrees to point opposite)
            this.compass.needle.style.transform = `rotate(${-angle + Math.PI}rad)`;
        },
        
        // Update mini-map
        updateMiniMap: function(delta) {
            if (!this.isActive) return;
            
            // Update at specified intervals
            this.miniMap.lastUpdate += delta;
            if (this.miniMap.lastUpdate < this.miniMap.updateInterval) return;
            this.miniMap.lastUpdate = 0;
            
            // Clear canvas
            this.miniMap.ctx.clearRect(0, 0, this.miniMap.size, this.miniMap.size);
            
            // Get character position
            if (!character || !character.controls) return;
            const pos = character.controls.position;
            
            // Draw frustum area
            if (camera) {
                // Calculate frustum edges
                const fov = camera.fov * Math.PI / 180; // Convert to radians
                const aspectRatio = camera.aspect;
                const nearDistance = 50; // Distance for frustum visualization
                
                // Get camera direction
                const direction = new THREE.Vector3(0, 0, -1);
                direction.applyQuaternion(camera.quaternion);
                const angle = Math.atan2(direction.x, direction.z);
                
                // Calculate half angles for horizontal FOV
                const halfFovH = Math.atan(Math.tan(fov / 2) * aspectRatio);
                
                // Draw frustum
                this.miniMap.ctx.save();
                this.miniMap.ctx.translate(this.miniMap.size/2, this.miniMap.size/2);
                this.miniMap.ctx.rotate(-angle);
                
                // Draw frustum area with transparency
                this.miniMap.ctx.fillStyle = 'rgba(255, 255, 0, 0.2)';
                this.miniMap.ctx.strokeStyle = 'rgba(255, 255, 0, 0.5)';
                this.miniMap.ctx.lineWidth = 1;
                
                this.miniMap.ctx.beginPath();
                this.miniMap.ctx.moveTo(0, 0);
                
                // Calculate frustum points
                const frustumDist = nearDistance * this.miniMap.scale;
                const leftX = -Math.sin(halfFovH) * frustumDist;
                const leftY = -Math.cos(halfFovH) * frustumDist;
                const rightX = Math.sin(halfFovH) * frustumDist;
                const rightY = -Math.cos(halfFovH) * frustumDist;
                
                this.miniMap.ctx.lineTo(leftX, leftY);
                this.miniMap.ctx.lineTo(rightX, rightY);
                this.miniMap.ctx.closePath();
                
                this.miniMap.ctx.fill();
                this.miniMap.ctx.stroke();
                
                this.miniMap.ctx.restore();
            }
            
            // Draw roads from the road texture renderer if available (main city structure)
            this.miniMap.ctx.strokeStyle = '#444444'; // Dark gray for roads
            this.miniMap.ctx.lineWidth = 2;
            
            // Try to access road data from the road texture renderer 
            if (window.roadTextureRenderer) {
                const roads = window.roadTextureRenderer.getNavigationRoads();
                if (roads && roads.length > 0) {
                    roads.forEach(road => {
                        if (road.points && road.points.length > 1) {
                            // Use different line width based on road type
                            let lineWidth = 1;
                            switch(road.type) {
                                case 'motorway':
                                case 'trunk':
                                    lineWidth = 4;
                                    break;
                                case 'primary':
                                case 'secondary':
                                    lineWidth = 3;
                                    break;
                                case 'tertiary':
                                case 'residential':
                                    lineWidth = 2;
                                    break;
                                default:
                                    lineWidth = 1;
                            }
                            
                            this.miniMap.ctx.lineWidth = lineWidth * this.miniMap.scale * 10; // Scale line width
                            this.miniMap.ctx.beginPath();
                            road.points.forEach((point, i) => {
                                const x = (point.x - pos.x) * this.miniMap.scale + this.miniMap.size/2;
                                const z = -(point.z - pos.z) * this.miniMap.scale + this.miniMap.size/2;
                                
                                if (i === 0) {
                                    this.miniMap.ctx.moveTo(x, z);
                                } else {
                                    this.miniMap.ctx.lineTo(x, z);
                                }
                            });
                            this.miniMap.ctx.stroke();
                        }
                    });
                    
                    // Reset line width for other elements
                    this.miniMap.ctx.lineWidth = 2;
                } else {
                    // Fallback: draw a simple grid representation if no detailed road data
                    if (window.cityBlockGenerator && window.cityBlockGenerator.bounds) {
                        const bounds = window.cityBlockGenerator.bounds;
                        
                        // Draw a simple grid to represent main roads
                        const gridSize = 100; // Size of blocks to draw in world coordinates
                        const boundsWidth = (bounds.maxLon - bounds.minLon) * 100000;
                        const boundsHeight = (bounds.maxLat - bounds.minLat) * 100000;
                        
                        // Adjust drawing based on character position
                        const offsetX = (bounds.minLon - window.coordinateSystem.centerLon) * 100000;
                        const offsetZ = (bounds.minLat - window.coordinateSystem.centerLat) * 100000;
                        
                        this.miniMap.ctx.strokeStyle = '#555555'; // Gray for roads
                        this.miniMap.ctx.lineWidth = 1;
                        
                        // Draw vertical roads
                        for (let i = 0; i <= boundsWidth; i += gridSize) {
                            if (i % (gridSize * 2) === 0) { // Major roads every 200m
                                const worldX = offsetX + i;
                                const mapStartX = (worldX - pos.x) * this.miniMap.scale + this.miniMap.size/2;
                                const mapStartZ = -(offsetZ - pos.z) * this.miniMap.scale + this.miniMap.size/2;
                                const mapEndZ = mapStartZ - (boundsHeight * this.miniMap.scale);
                                
                                this.miniMap.ctx.beginPath();
                                this.miniMap.ctx.moveTo(mapStartX, mapStartZ);
                                this.miniMap.ctx.lineTo(mapStartX, mapEndZ);
                                this.miniMap.ctx.stroke();
                            }
                        }
                        
                        // Draw horizontal roads
                        for (let i = 0; i <= boundsHeight; i += gridSize) {
                            if (i % (gridSize * 2) === 0) { // Major roads every 200m
                                const worldZ = offsetZ + i;
                                const mapStartX = (offsetX - pos.x) * this.miniMap.scale + this.miniMap.size/2;
                                const mapEndX = mapStartX + (boundsWidth * this.miniMap.scale);
                                const mapZ = -(worldZ - pos.z) * this.miniMap.scale + this.miniMap.size/2;
                                
                                this.miniMap.ctx.beginPath();
                                this.miniMap.ctx.moveTo(mapStartX, mapZ);
                                this.miniMap.ctx.lineTo(mapEndX, mapZ);
                                this.miniMap.ctx.stroke();
                            }
                        }
                    }
                }
            }
            
            // Draw buildings (smaller dots) as secondary detail if available
            this.miniMap.ctx.fillStyle = '#777777'; // Lighter gray
            
            if (window.buildingSystem && window.buildingSystem.buildings) {
                window.buildingSystem.buildings.forEach(building => {
                    if (building.center) {
                        const x = (building.center.x - pos.x) * this.miniMap.scale + this.miniMap.size/2;
                        const z = -(building.center.z - pos.z) * this.miniMap.scale + this.miniMap.size/2;
                        
                        // Only draw if within mini-map bounds
                        if (x >= 0 && x < this.miniMap.size && z >= 0 && z < this.miniMap.size) {
                            this.miniMap.ctx.fillRect(x - 1, z - 1, 2, 2);
                        }
                    }
                });
            }
            
            // Draw player marker (on top of everything) - Made more visible
            // Draw a larger, more distinctive player indicator
            this.miniMap.ctx.fillStyle = '#ff0000'; // Bright red
            this.miniMap.ctx.strokeStyle = '#ffffff'; // White outline
            this.miniMap.ctx.lineWidth = 3;
            
            // Draw a triangle that points in the direction the player is facing
            const direction = new THREE.Vector3(0, 0, -1);
            direction.applyQuaternion(camera.quaternion);
            const angle = Math.atan2(direction.x, direction.z);
            
            this.miniMap.ctx.save();
            this.miniMap.ctx.translate(this.miniMap.size/2, this.miniMap.size/2);
            this.miniMap.ctx.rotate(angle); // Rotate to match player direction
            
            // Draw a triangle pointing "up" which will be in the direction the player is facing
            this.miniMap.ctx.beginPath();
            this.miniMap.ctx.moveTo(0, -8);  // Tip of the triangle
            this.miniMap.ctx.lineTo(-5, 4);  // Bottom left
            this.miniMap.ctx.lineTo(5, 4);   // Bottom right
            this.miniMap.ctx.closePath();
            this.miniMap.ctx.fill();
            this.miniMap.ctx.stroke();
            
            this.miniMap.ctx.restore();
            
            // Draw a pulsating circle around the player for additional visibility
            this.miniMap.ctx.strokeStyle = '#00ffff'; // Cyan
            this.miniMap.ctx.lineWidth = 1;
            this.miniMap.ctx.beginPath();
            this.miniMap.ctx.arc(this.miniMap.size/2, this.miniMap.size/2, 12, 0, Math.PI * 2);
            this.miniMap.ctx.stroke();
        },
        
        // Add building to mini-map
        addBuilding: function(building) {
            this.miniMap.buildings.push(building);
        },
        
        // Update navigation system
        update: function(delta) {
            this.updateCompass();
            this.updateMiniMap(delta);
        },
        
        // Toggle navigation visibility (now handles unified compass-minimap)
        toggle: function() {
            this.isActive = !this.isActive;
            this.compass.container.style.display = this.isActive ? 'flex' : 'none';
            // Note: miniMap container no longer exists as separate element since they're combined
        }
    };
    
    return navigationSystem.init();
}

// Make it globally available
window.createNavigationSystem = createNavigationSystem; 