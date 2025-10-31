// stats.js - Integrated performance stats display

function createStatsDisplay() {
    const container = document.createElement('div');
    container.id = 'performancePanel';
    container.className = 'active';
    container.innerHTML = `
        <h3 style="margin-top: 0;">Performance</h3>
        <div class="perf-stat">FPS: <span id="fps" class="perf-good">0</span></div>
        <div class="perf-stat">Draw Calls: <span id="drawCalls" class="perf-good">0</span></div>
        <div class="perf-stat">Triangles: <span id="triangles" class="perf-good">0</span></div>
        <div class="perf-stat">Geometries: <span id="geometries" class="perf-good">0</span></div>
        <div class="perf-stat">Textures: <span id="textures" class="perf-good">0</span></div>
        <hr style="margin: 5px 0; border: 1px solid #555;">
        <div class="perf-stat">Culling Savings: <span id="cullingSavings" class="perf-good">0%</span></div>
        <div class="perf-stat">Instances: <span id="instanceStats" class="perf-good">0/0</span></div>
        <div class="perf-stat">Buildings: <span id="buildingStats" class="perf-good">0/0</span></div>
        <div class="perf-stat">Roads: <span id="roadStats" class="perf-good">0/0</span></div>
        <div class="perf-stat">Spatial Cells: <span id="spatialStats" class="perf-good">0/0</span></div>
        <hr style="margin: 5px 0; border: 1px solid #555;">
        <div class="perf-stat" style="font-size: 10px;">
            <div>Building Culling: <span id="buildingCullingRatio" class="perf-good">0%</span></div>
            <div>Road Culling: <span id="roadCullingRatio" class="perf-good">0%</span></div>
            <div>Total Culled: <span id="totalCulledCount" class="perf-good">0</span></div>
        </div>
    `;
    document.body.appendChild(container);
    
    let visible = true;
    let lastTime = performance.now();
    let frames = 0;
    
    function updateInstanceStats(buildingSystem, roadSystem, spatialCullingSystem) {
        let totalInstances = 0;
        let visibleInstances = 0;
        let totalBuildings = 0;
        let visibleBuildings = 0;
        let totalRoads = 0;
        let visibleRoads = 0;
        
        // Count building instances
        if (buildingSystem && buildingSystem.instancedMeshes) {
            buildingSystem.instancedMeshes.forEach(pool => {
                totalBuildings += pool.mesh.count;
                totalInstances += pool.mesh.count;
                if (pool.mesh.geometry.attributes.instanceVisibility) {
                    const visibility = pool.mesh.geometry.attributes.instanceVisibility.array;
                    for (let i = 0; i < visibility.length; i++) {
                        if (visibility[i] > 0.5) {
                            visibleBuildings++;
                            visibleInstances++;
                        }
                    }
                }
            });
        } else if (buildingSystem && buildingSystem.buildingMeshes) {
            // Handle regular building meshes
            totalBuildings = buildingSystem.buildingMeshes.length;
            totalInstances += totalBuildings;
            visibleBuildings = buildingSystem.buildingMeshes.filter(mesh => mesh.visible).length;
            visibleInstances += visibleBuildings;
        }
        
        // Count road instances
        if (roadSystem && roadSystem.instanceVisibility) {
            totalRoads = roadSystem.instanceCount;
            totalInstances += totalRoads;
            const visibility = roadSystem.instanceVisibility;
            for (let i = 0; i < visibility.length; i++) {
                if (visibility[i] > 0.5) {
                    visibleRoads++;
                    visibleInstances++;
                }
            }
        } else if (roadSystem && roadSystem.roadMeshes) {
            // Handle regular road meshes
            totalRoads = roadSystem.roadMeshes.length;
            totalInstances += totalRoads;
            visibleRoads = roadSystem.roadMeshes.filter(mesh => mesh.visible).length;
            visibleInstances += visibleRoads;
        }
        
        // Get spatial culling stats if available
        let spatialStats = '';
        if (spatialCullingSystem) {
            const stats = spatialCullingSystem.getStats();
            spatialStats = `${stats.visibleCells}/${stats.totalCells}`;
        }
        
        // Calculate culling percentages
        const totalCullingPercentage = totalInstances > 0 ?
            ((totalInstances - visibleInstances) / totalInstances * 100).toFixed(1) : 0;
        const buildingCullingPercentage = totalBuildings > 0 ?
            ((totalBuildings - visibleBuildings) / totalBuildings * 100).toFixed(1) : 0;
        const roadCullingPercentage = totalRoads > 0 ?
            ((totalRoads - visibleRoads) / totalRoads * 100).toFixed(1) : 0;
        
        // Helper function to get performance class
        const getPerfClass = (percentage) => {
            return percentage > 50 ? 'perf-good' :
                   percentage > 25 ? 'perf-warning' : 'perf-bad';
        };
        
        // Update DOM elements
        const instanceStatsElement = document.getElementById('instanceStats');
        const buildingStatsElement = document.getElementById('buildingStats');
        const roadStatsElement = document.getElementById('roadStats');
        const spatialStatsElement = document.getElementById('spatialStats');
        const cullingSavingsElement = document.getElementById('cullingSavings');
        const buildingCullingElement = document.getElementById('buildingCullingRatio');
        const roadCullingElement = document.getElementById('roadCullingRatio');
        const totalCulledElement = document.getElementById('totalCulledCount');
        
        if (instanceStatsElement) {
            instanceStatsElement.textContent = `${visibleInstances}/${totalInstances}`;
            instanceStatsElement.className = getPerfClass(totalCullingPercentage);
        }
        
        if (buildingStatsElement) {
            buildingStatsElement.textContent = `${visibleBuildings}/${totalBuildings}`;
            buildingStatsElement.className = getPerfClass(buildingCullingPercentage);
        }
        
        if (roadStatsElement) {
            roadStatsElement.textContent = `${visibleRoads}/${totalRoads}`;
            roadStatsElement.className = getPerfClass(roadCullingPercentage);
        }
        
        if (spatialStatsElement && spatialStats) {
            spatialStatsElement.textContent = spatialStats;
        }
        
        if (cullingSavingsElement) {
            cullingSavingsElement.textContent = `${totalCullingPercentage}%`;
            cullingSavingsElement.className = getPerfClass(totalCullingPercentage);
        }
        
        if (buildingCullingElement) {
            buildingCullingElement.textContent = `${buildingCullingPercentage}%`;
            buildingCullingElement.className = getPerfClass(buildingCullingPercentage);
        }
        
        if (roadCullingElement) {
            roadCullingElement.textContent = `${roadCullingPercentage}%`;
            roadCullingElement.className = getPerfClass(roadCullingPercentage);
        }
        
        if (totalCulledElement) {
            const totalCulled = totalInstances - visibleInstances;
            totalCulledElement.textContent = totalCulled;
            totalCulledElement.className = getPerfClass(totalCullingPercentage);
        }
        
        // Reduce console logging - only log every 300 frames (5 seconds at 60fps) and only if significant culling is happening
        if (frames % 300 === 0 && totalCullingPercentage > 10) {
            console.log(`🎯 Culling Stats: ${totalCullingPercentage}% saved (${totalInstances - visibleInstances}/${totalInstances} objects culled)`);
        }
    }
    
    return {
        toggle: function() {
            visible = !visible;
            container.style.display = visible ? 'block' : 'none';
        },
        
        update: function(renderer, cullingStats) {
            if (!visible) return;
            
            frames++;
            const time = performance.now();
            
            // Update FPS every second
            if (time >= lastTime + 1000) {
                const fps = Math.round((frames * 1000) / (time - lastTime));
                document.getElementById('fps').textContent = fps;
                document.getElementById('fps').className = fps >= 55 ? 'perf-good' : 
                                                         fps >= 30 ? 'perf-warning' : 'perf-bad';
                
                frames = 0;
                lastTime = time;
            }
            
            // Update renderer stats
            const info = renderer.info;
            document.getElementById('drawCalls').textContent = info.render.calls;
            document.getElementById('triangles').textContent = info.render.triangles;
            document.getElementById('geometries').textContent = info.memory.geometries;
            document.getElementById('textures').textContent = info.memory.textures;
            
            // Update instance stats
            updateInstanceStats(
                window.buildingSystem,
                window.roadSystem,
                window.spatialCullingSystem
            );
        }
    };
}

// Export for use in other files
window.createStatsDisplay = createStatsDisplay;
