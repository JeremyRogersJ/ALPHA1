// performance-monitor.js - Performance monitoring for the streaming system

// Performance monitoring system
class StreamingPerformanceMonitor {
  constructor() {
    this.frameHistory = [];
    this.maxHistory = 60; // 1 second at 60fps
    this.tileLoadTimes = [];
    this.maxTileLoadHistory = 20;
    
    this.metrics = {
      avgFrameTime: 0,
      minFrameTime: Infinity,
      maxFrameTime: 0,
      frameRate: 0,
      tilesLoadedPerSec: 0,
      memoryUsage: 0
    };
  }

  recordFrameTime(time) {
    this.frameHistory.push(time);
    if (this.frameHistory.length > this.maxHistory) {
      this.frameHistory.shift();
    }
    
    // Update metrics
    this.metrics.avgFrameTime = this.frameHistory.reduce((a, b) => a + b, 0) / this.frameHistory.length;
    this.metrics.minFrameTime = Math.min(...this.frameHistory);
    this.metrics.maxFrameTime = Math.max(...this.frameHistory);
    this.metrics.frameRate = 1000 / this.metrics.avgFrameTime;
  }

  recordTileLoadTime(time) {
    this.tileLoadTimes.push(time);
    if (this.tileLoadTimes.length > this.maxTileLoadHistory) {
      this.tileLoadTimes.shift();
    }
    
    this.metrics.tilesLoadedPerSec = this.tileLoadTimes.length > 0 ? 
      1000 / (this.tileLoadTimes.reduce((a, b) => a + b, 0) / this.tileLoadTimes.length) : 0;
  }

  getMetrics() {
    return { ...this.metrics };
  }

  // Adaptive settings based on performance
  getAdaptiveSettings() {
    const frameRate = this.metrics.frameRate;
    
    if (frameRate < 30) {
      // Performance is poor, reduce quality
      return {
        renderDistance: 3, // Reduce to 3x3 tiles
        lodDistance: { near: 30, medium: 100, far: 200 }, // Closer LOD transitions
        maxConcurrentLoads: 1 // Reduce concurrent tile loads
      };
    } else if (frameRate < 55) {
      // Moderate performance, standard settings
      return {
        renderDistance: 4,
        lodDistance: { near: 50, medium: 150, far: 300 },
        maxConcurrentLoads: 2
      };
    } else {
      // Good performance, can increase quality
      return {
        renderDistance: 5,
        lodDistance: { near: 50, medium: 150, far: 300 },
        maxConcurrentLoads: 3
      };
    }
  }
}

// Performance overlay UI
class PerformanceOverlay {
  constructor() {
    // Create UI container
    this.container = document.createElement('div');
    this.container.id = 'performance-overlay';
    this.container.style.position = 'fixed';
    this.container.style.top = '10px';
    this.container.style.right = '10px';
    this.container.style.backgroundColor = 'rgba(0, 0, 0, 0.7)';
    this.container.style.color = 'white';
    this.container.style.padding = '10px';
    this.container.style.borderRadius = '5px';
    this.container.style.fontFamily = 'monospace';
    this.container.style.fontSize = '12px';
    this.container.style.zIndex = '10000';
    this.container.style.display = 'block'; // Initially visible
    
    // Create content elements
    this.fpsElement = document.createElement('div');
    this.fpsElement.textContent = 'FPS: --';
    
    this.tilesElement = document.createElement('div');
    this.tilesElement.textContent = 'Loaded Tiles: --';
    
    this.buildingsElement = document.createElement('div');
    this.buildingsElement.textContent = 'Buildings: --';
    
    this.lodElement = document.createElement('div');
    this.lodElement.textContent = 'LOD Distance: --';
    
    this.container.appendChild(this.fpsElement);
    this.container.appendChild(this.tilesElement);
    this.container.appendChild(this.buildingsElement);
    this.container.appendChild(this.lodElement);
    
    document.body.appendChild(this.container);
  }

  update(metrics, tileManager, buildingSystem) {
    // Update FPS display
    this.fpsElement.textContent = `FPS: ${metrics.frameRate ? metrics.frameRate.toFixed(1) : '--'}`;
    
    // Update tile count
    if (tileManager) {
      this.tilesElement.textContent = `Loaded Tiles: ${tileManager.loadedTiles.size}`;
      
      // Update LOD distance
      if (tileManager.lodManager && tileManager.lodManager.buildingLODThresholds) {
        const lodDistance = tileManager.lodManager.buildingLODThresholds;
        this.lodElement.textContent = `LOD: near=${lodDistance.near}, far=${lodDistance.far}`;
      } else {
        this.lodElement.textContent = 'LOD: --';
      }
    } else {
      this.tilesElement.textContent = 'Loaded Tiles: --';
      this.lodElement.textContent = 'LOD: --';
    }
    
    // Update building count
    if (tileManager) {
      // Count buildings from loaded tiles
      let totalBuildings = 0;
      for (const [key, tile] of tileManager.loadedTiles) {
        if (tile.buildings && Array.isArray(tile.buildings)) {
          totalBuildings += tile.buildings.length;
        }
      }
      this.buildingsElement.textContent = `Buildings: ${totalBuildings}`;
    } else {
      this.buildingsElement.textContent = 'Buildings: --';
    }
  }
}

// Make classes available globally
window.StreamingPerformanceMonitor = StreamingPerformanceMonitor;
window.PerformanceOverlay = PerformanceOverlay;