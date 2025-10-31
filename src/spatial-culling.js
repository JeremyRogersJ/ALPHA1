// Spatial Culling System for Buildings and Roads
// Provides efficient spatial partitioning and visibility culling

class SpatialCullingSystem {
    constructor(cellSize = 100) {
        this.cellSize = cellSize;
        this.cells = new Map();
        this.instancedMeshes = new Map();
        this.stats = {
            totalInstances: 0,
            visibleInstances: 0,
            culledInstances: 0,
            totalCells: 0,
            visibleCells: 0
        };
    }
    
    registerInstancedMesh(name, mesh, instances) {
        this.instancedMeshes.set(name, { mesh, instances });
        
        // Build spatial hash
        instances.forEach(instance => {
            const keys = this.getKeysForBounds(instance.boundingSphere);
            keys.forEach(key => {
                if (!this.cells.has(key)) {
                    this.cells.set(key, []);
                }
                this.cells.get(key).push({ name, instance });
            });
        });
        
        this.stats.totalInstances += instances.length;
        this.stats.totalCells = this.cells.size;
    }
    
    getKeysForBounds(sphere) {
        const keys = [];
        const minX = Math.floor((sphere.center.x - sphere.radius) / this.cellSize);
        const maxX = Math.floor((sphere.center.x + sphere.radius) / this.cellSize);
        const minZ = Math.floor((sphere.center.z - sphere.radius) / this.cellSize);
        const maxZ = Math.floor((sphere.center.z + sphere.radius) / this.cellSize);
        
        for (let x = minX; x <= maxX; x++) {
            for (let z = minZ; z <= maxZ; z++) {
                keys.push(`${x},${z}`);
            }
        }
        
        return keys;
    }
    
    getVisibleCells(camera, frustum) {
        // Calculate camera's view bounds
        const cameraPos = camera.position;
        const viewDistance = camera.far;
        const fov = camera.fov * Math.PI / 180;
        const aspect = camera.aspect;
        
        // Calculate view cone bounds
        const halfHeight = Math.tan(fov / 2) * viewDistance;
        const halfWidth = halfHeight * aspect;
        
        const minX = Math.floor((cameraPos.x - halfWidth) / this.cellSize);
        const maxX = Math.floor((cameraPos.x + halfWidth) / this.cellSize);
        const minZ = Math.floor((cameraPos.z - halfHeight) / this.cellSize);
        const maxZ = Math.floor((cameraPos.z + halfHeight) / this.cellSize);
        
        const visibleCells = new Set();
        
        // Get cells in view cone
        for (let x = minX; x <= maxX; x++) {
            for (let z = minZ; z <= maxZ; z++) {
                const key = `${x},${z}`;
                if (this.cells.has(key)) {
                    visibleCells.add(key);
                }
            }
        }
        
        this.stats.visibleCells = visibleCells.size;
        return visibleCells;
    }
    
    updateVisibility(camera) {
        const frustum = new THREE.Frustum();
        const matrix = new THREE.Matrix4();
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(matrix);
        
        // Reset stats
        this.stats.visibleInstances = 0;
        this.stats.culledInstances = 0;
        
        // Get visible cells based on camera frustum
        const visibleCells = this.getVisibleCells(camera, frustum);
        
        // Reset all visibility
        this.instancedMeshes.forEach(({ mesh }) => {
            if (mesh.geometry.attributes.instanceVisibility) {
                mesh.geometry.attributes.instanceVisibility.array.fill(0);
            }
        });
        
        // Update visibility for instances in visible cells
        visibleCells.forEach(key => {
            const entries = this.cells.get(key) || [];
            entries.forEach(({ name, instance }) => {
                const { mesh } = this.instancedMeshes.get(name);
                const visible = frustum.intersectsSphere(instance.boundingSphere);
                
                if (visible && mesh.geometry.attributes.instanceVisibility) {
                    mesh.geometry.attributes.instanceVisibility.array[instance.index] = 1;
                    this.stats.visibleInstances++;
                } else {
                    this.stats.culledInstances++;
                }
            });
        });
        
        // Mark for GPU update
        this.instancedMeshes.forEach(({ mesh }) => {
            if (mesh.geometry.attributes.instanceVisibility) {
                mesh.geometry.attributes.instanceVisibility.needsUpdate = true;
            }
        });
    }
    
    getStats() {
        return {
            ...this.stats,
            cullingRatio: this.stats.totalInstances > 0 ? 
                (this.stats.culledInstances / this.stats.totalInstances * 100).toFixed(1) : 0
        };
    }
    
    logStats() {
        const stats = this.getStats();
        console.log('\n=== Spatial Culling Statistics ===');
        console.log(`Total Instances: ${stats.totalInstances}`);
        console.log(`Visible Instances: ${stats.visibleInstances}`);
        console.log(`Culled Instances: ${stats.culledInstances}`);
        console.log(`Culling Ratio: ${stats.cullingRatio}%`);
        console.log(`Total Cells: ${stats.totalCells}`);
        console.log(`Visible Cells: ${stats.visibleCells}`);
        console.log('================================\n');
    }
    
    dispose() {
        this.cells.clear();
        this.instancedMeshes.clear();
        this.stats = {
            totalInstances: 0,
            visibleInstances: 0,
            culledInstances: 0,
            totalCells: 0,
            visibleCells: 0
        };
    }
}

// Export for use in other files
window.SpatialCullingSystem = SpatialCullingSystem; 