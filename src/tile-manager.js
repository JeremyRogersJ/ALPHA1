// tile-manager.js - Manages tile loading and unloading for streaming OSM data
import * as THREE from 'three';
import CityBlockFoundationGenerator from './city-block-foundation-generator.js';
// Import LODManager - update path as needed based on your actual file structure
// import LODManager from './lod-manager.js';

// Import building creation function from your Buildings.js file
// Update the import to match the actual function name and path in your project
// import { createBuildingMeshWithLOD } from './Buildings.js';

// Define a fallback LODManager if the actual one is not available
class FallbackLODManager {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
  }
  
  getLODLevel(distance) {
    if (distance < 200) return 'full';
    if (distance < 500) return 'imposter';
    return 'none';
  }
}

class TileManager {
  constructor(scene, coordinateSystem, renderer, camera) {
    this.scene = scene;
    this.coordinateSystem = coordinateSystem;
    this.renderer = renderer;
    this.camera = camera;
    this.loadedTiles = new Map();
    this.loadingQueue = [];
    this.processingQueue = [];
    
    // Tile settings - match your existing system
    this.tileSize = 0.01; // Adjust based on desired tile size (in lat/lon degrees)
    this.tileResolution = 30; // Subdivision resolution for ground plane
    this.renderDistance = 2; // Radius of tiles to keep loaded (reduced to avoid API rate limits: from 11x11=121 tiles to 5x5=25 tiles)
    this.maxConcurrentLoads = 2; // Limit concurrent network requests
    
    // LOD Manager for imposter system - using fallback until actual import is resolved
    this.lodManager = new FallbackLODManager(scene, renderer);
    
    // Cache for OSM data
    this.osmCache = new Map();
    
    // Ground material for each tile (kept for fallback/transition)
    this.groundMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xC19A6B,
      roughness: 0.9,
      metalness: 0.0
    });
    
    // City block foundation generator with reference to this tile manager
    this.cityBlockGenerator = new CityBlockFoundationGenerator(scene, this);
  }

  // Determine which tiles should be loaded based on player position
  updateTileVisibility(playerPosition) {
    // Convert world position back to lat/lon to determine current tile
    // The coordinate system uses: x = (lon - centerLon) * 100000, z = (lat - centerLat) * -100000
    // So: lon = x / 100000 + centerLon, lat = z / -100000 + centerLat
    const currentLat = playerPosition.z / -100000 + this.coordinateSystem.centerLat;
    const currentLon = playerPosition.x / 100000 + this.coordinateSystem.centerLon;
    
    const currentTileX = Math.floor(currentLon / this.tileSize);
    const currentTileZ = Math.floor(currentLat / this.tileSize);
    
    // Determine tiles within render distance
    const tilesToLoad = new Set();
    for (let dx = -this.renderDistance; dx <= this.renderDistance; dx++) {
      for (let dz = -this.renderDistance; dz <= this.renderDistance; dz++) {
        const tileX = currentTileX + dx;
        const tileZ = currentTileZ + dz;
        const tileKey = `${tileX},${tileZ}`;
        tilesToLoad.add(tileKey);
      }
    }
    
    // Load new tiles and unload distant ones
    this.manageTileLoading(tilesToLoad);
    
    // Update LOD for all loaded buildings
    this.updateLODForLoadedTiles();
  }

  async loadTile(tileKey) {
    if (this.loadedTiles.has(tileKey) || this.loadingQueue.includes(tileKey)) {
      return; // Already loaded or loading
    }
    
    // Add to loading queue
    this.loadingQueue.push(tileKey);
    this.processLoadingQueue();
  }

  async processLoadingQueue() {
    // Process only up to maxConcurrentLoads
    const toProcess = this.loadingQueue.splice(0, this.maxConcurrentLoads - this.processingQueue.length);
    
    for (const tileKey of toProcess) {
      if (this.processingQueue.includes(tileKey)) continue;
      
      this.processingQueue.push(tileKey);
      this.loadTileAsync(tileKey)
        .then(() => {
          const index = this.processingQueue.indexOf(tileKey);
          if (index > -1) this.processingQueue.splice(index, 1);
        })
        .catch(error => {
          console.error(`Error loading tile ${tileKey}:`, error);
          const index = this.processingQueue.indexOf(tileKey);
          if (index > -1) this.processingQueue.splice(index, 1);
        });
    }
  }

  async loadTileAsync(tileKey) {
    if (this.loadedTiles.has(tileKey)) return;

    const [tileX, tileZ] = tileKey.split(',').map(Number);
    
    // Calculate bounding box for this tile to match coordinate system
    const minLat = tileZ * this.tileSize;
    const maxLat = (tileZ + 1) * this.tileSize;
    const minLon = tileX * this.tileSize;
    const maxLon = (tileX + 1) * this.tileSize;
    
    // Try to get from cache first
    let osmData;
    if (this.osmCache.has(tileKey)) {
      osmData = this.osmCache.get(tileKey);
      console.log(`Loaded tile ${tileKey} from cache`);
    } else {
      // Fetch from OSM API
      osmData = await this.fetchTileOSMData(minLat, minLon, maxLat, maxLon);
      
      // Only cache if we got real data
      if (osmData.elements && osmData.elements.length > 0) {
        this.osmCache.set(tileKey, osmData);
      }
    }
    
    // Skip empty tiles
    if (!osmData.elements || osmData.elements.length === 0) {
      console.log(`Tile ${tileKey} is empty or failed to load - skipping`);
      
      // Still mark as loaded to prevent repeated attempts
      this.loadedTiles.set(tileKey, {
        group: new THREE.Group(),
        buildings: [],
        roads: [],
        cityBlocks: [],
        loadTime: Date.now()
      });
      
      return;
    }
    
    // Create tile group
    const tileGroup = new THREE.Group();
    tileGroup.userData = { tileKey, type: 'tile' };
    
    // Calculate world offsets for this tile - this matches your existing coordinate system
    const worldX = tileX * (this.tileSize * 100000); // Convert to world units
    const worldZ = tileZ * (this.tileSize * 100000);
    
    // Generate city blocks for this tile using the corrected coordinate system
    let cityBlocks = [];
    try {
      cityBlocks = this.cityBlockGenerator.generateCityBlocks(osmData, tileX, tileZ, this.tileSize);
      
      // Add city block foundations to the tile group
      cityBlocks.forEach(block => {
        if (block && block.mesh) {
          tileGroup.add(block.mesh);
        }
      });
    } catch (error) {
      console.error(`Error generating city blocks for tile ${tileKey}:`, error);
      cityBlocks = [];
    }
    
    // Process OSM data into buildings and roads (existing functionality)
    const { buildings, roads } = await this.processOSMData(osmData, tileX, tileZ);
    
    // Add buildings to tile group with proper positioning
    buildings.forEach(building => {
      try {
        // Check if the function exists
        if (typeof window.createBuildingMeshWithLOD === 'function') {
          const buildingMesh = window.createBuildingMeshWithLOD(building, 0, this.lodManager);
          if (buildingMesh) {
            tileGroup.add(buildingMesh);
          }
        } else if (typeof createBuildingMeshWithLOD === 'function') {
          // Try without window prefix
          const buildingMesh = createBuildingMeshWithLOD(building, 0, this.lodManager);
          if (buildingMesh) {
            tileGroup.add(buildingMesh);
          }
        } else {
          // Use existing building creation logic from Buildings.js
          try {
            // Create shape from building outline like in the frustum building system
            const shape = new THREE.Shape();
            shape.moveTo(building.coords[0].x, building.coords[0].z);
            
            for (let i = 1; i < building.coords.length; i++) {
              shape.lineTo(building.coords[i].x, building.coords[i].z);
            }
            shape.lineTo(building.coords[0].x, building.coords[0].z);
          
            // Set height
            const height = building.height || (5 + Math.random() * 25);
          
            // Create geometry
            const geometry = new THREE.ExtrudeGeometry(shape, {
                steps: 1,
                depth: height,
                bevelEnabled: false
            });
          
            // Use a color from the existing palette in Buildings.js
            const colorPalette = [
                0x00FF00, // Bright green
                0x32CD32, // Lime green
                0x00FA9A, // Medium spring green
                0x3CB371, // Medium sea green
                0x2E8B57, // Sea green
                0x228B22, // Forest green
                0x008000, // Green default
                0x006400, // Dark green
                0x90EE90, // Light green
                0x98FB98, // Pale green
                0x00FF7F, // Spring green
                0x00FA9A, // Medium spring green
                0x00FF00, // Lime
                0x7FFF00, // Chartreuse
                0x7CFC00, // Lawn green
                0xADFF2F  // Green yellow
            ];
          
            const colorIndex = (building.id || 0) % colorPalette.length;
            const material = new THREE.MeshLambertMaterial({ color: colorPalette[colorIndex] });
          
            // Create mesh
            const buildingMesh = new THREE.Mesh(geometry, material);
            buildingMesh.rotation.x = -Math.PI / 2; // Match the coordinate system
            buildingMesh.castShadow = true;
            buildingMesh.receiveShadow = true;
            buildingMesh.position.set(0, height / 2, 0); // Position the mesh properly
          
            tileGroup.add(buildingMesh);
          } catch (fallbackError) {
            console.warn('Both building creation methods failed, creating basic building:', fallbackError);
            // Create a basic building representation as fallback
            const width = 10;
            const depth = 10;
            const geometry = new THREE.BoxGeometry(width, building.height, depth);
            const material = new THREE.MeshLambertMaterial({ 
              color: new THREE.Color(Math.random() * 0xffffff)  // Random color for visibility
            });
            const basicMesh = new THREE.Mesh(geometry, material);
            basicMesh.position.set(building.center.x, building.height / 2, building.center.z);
            basicMesh.userData = { lodData: { fullGeometryMesh: basicMesh } }; // Basic LOD data
            tileGroup.add(basicMesh);
          }
        }
      } catch (e) {
        console.warn('Building creation function not found, creating basic building:', e);
        // Create a basic building representation as fallback
        const width = 10;
        const depth = 10;
        const geometry = new THREE.BoxGeometry(width, building.height, depth);
        const material = new THREE.MeshLambertMaterial({ 
          color: new THREE.Color(Math.random() * 0xffffff)  // Random color for visibility
        });
        const basicMesh = new THREE.Mesh(geometry, material);
        basicMesh.position.set(building.center.x, building.height / 2, building.center.z);
        basicMesh.userData = { lodData: { fullGeometryMesh: basicMesh } }; // Basic LOD data
        tileGroup.add(basicMesh);
      }
    });
    
    // Add roads to tile group (visual representation - these don't need to match the cut-out roads)
    roads.forEach(road => {
      const roadMesh = this.createRoadMesh(road);
      // Roads from createRoadMesh should already be positioned correctly
      tileGroup.add(roadMesh);
    });
    
    // Position tile group in world space - this should match your existing system
    tileGroup.position.set(worldX, 0, worldZ);
    
    // Add to scene and track
    this.scene.add(tileGroup);
    this.loadedTiles.set(tileKey, {
      group: tileGroup,
      buildings: buildings,
      roads: roads,
      cityBlocks: cityBlocks, // Track city blocks
      loadTime: Date.now()
    });
    
    console.log(`Tile ${tileKey} loaded with ${buildings.length} buildings, ${roads.length} roads, and ${cityBlocks.length} city blocks`);
  }

  async fetchTileOSMData(minLat, minLon, maxLat, maxLon) {
    const query = `
      [out:json][timeout:25];
      (
        way["building"](${minLat},${minLon},${maxLat},${maxLon});
        relation["building"](${minLat},${minLon},${maxLat},${maxLon});
        way["highway"](${minLat},${minLon},${maxLat},${maxLon});
        relation["highway"](${minLat},${minLon},${maxLat},${maxLon});
      );
      out body;
      >;
      out skel qt;
    `;
    
    try {
      // Add a small delay between requests to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 100));
      
      const response = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: "data=" + encodeURIComponent(query)
      });
      
      if (!response.ok) {
        if (response.status === 429) {
          console.warn('Rate limited by Overpass API. Waiting before retry...');
          // Wait longer if rate limited
          await new Promise(resolve => setTimeout(resolve, 2000));
          // Return empty data to prevent further requests for now
          return { elements: [] };
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Error fetching OSM data:', error);
      // Try backup server
      try {
        const backupUrl = "https://overpass.kumi.systems/api/interpreter";
        const backupResponse = await fetch(backupUrl, {
          method: "POST",
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: "data=" + encodeURIComponent(query)
        });
        
        if (!backupResponse.ok) {
          if (backupResponse.status === 429) {
            console.warn('Rate limited by backup Overpass API.');
            return { elements: [] };
          }
          throw new Error(`HTTP error from backup! status: ${backupResponse.status}`);
        }
        return await backupResponse.json();
      } catch (backupError) {
        console.error('Error fetching from backup server:', backupError);
        
        // Return empty data instead of throwing to prevent game from breaking
        console.warn('⚠️ Using empty tile data as fallback');
        return {
          elements: []
        };
      }
    }
  }

  async processOSMData(osmData, tileX, tileZ) {
    const nodes = {};
    const buildings = [];
    const roads = [];

    // Extract nodes
    osmData.elements.forEach(element => {
      if (element.type === "node") {
        nodes[element.id] = { lat: element.lat, lon: element.lon };
      }
    });

    // Process ways
    osmData.elements.forEach((element, index) => {
      if (element.type === "way" && element.tags) {
        if (element.tags.building) {
          // Process building
          const buildingNodes = [];
          element.nodes.forEach(nodeId => {
            if (nodes[nodeId]) {
              buildingNodes.push(nodes[nodeId]);
            }
          });

          if (buildingNodes.length >= 3) {
            const coords = buildingNodes.map(node => {
              // Convert to local coordinates relative to tile
              const localX = (node.lon - (tileX * this.tileSize)) * 100000;
              const localZ = (node.lat - (tileZ * this.tileSize)) * -100000;
              return { x: localX, z: localZ };
            });

            const centerX = coords.reduce((sum, coord) => sum + coord.x, 0) / coords.length;
            const centerZ = coords.reduce((sum, coord) => sum + coord.z, 0) / coords.length;
            const center = new THREE.Vector3(centerX, 0, centerZ);

            let height = 10 + Math.random() * 25;
            if (element.tags["building:levels"]) {
              const levels = parseFloat(element.tags["building:levels"]);
              if (!isNaN(levels)) height = levels * 3;
            }
            if (element.tags.height) {
              const osmHeight = parseFloat(element.tags.height);
              if (!isNaN(osmHeight)) height = osmHeight;
            }

            buildings.push({
              id: `building-${element.id || index}`,
              coords: coords,
              center: center,
              height: height,
              type: element.tags.building
            });
          }
        } else if (element.tags.highway) {
          // Process road
          const roadNodes = [];
          element.nodes.forEach(nodeId => {
            if (nodes[nodeId]) {
              roadNodes.push(nodes[nodeId]);
            }
          });

          if (roadNodes.length >= 2) {
            const points = roadNodes.map(node => {
              const localX = (node.lon - (tileX * this.tileSize)) * 100000;
              const localZ = (node.lat - (tileZ * this.tileSize)) * -100000;
              return new THREE.Vector3(localX, 0.02, localZ);
            });

            roads.push({
              id: `road-${element.id || index}`,
              points: points,
              type: element.tags.highway
            });
          }
        }
      }
    });

    return { buildings, roads };
  }

  createRoadMesh(roadData) {
    const points = roadData.points;
    if (points.length < 2) return null;

    // Create road geometry from points
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({ color: 0x888888, linewidth: 2 });
    const roadMesh = new THREE.Line(geometry, material);
    
    return roadMesh;
  }

  manageTileLoading(tilesToLoad) {
    // Unload distant tiles
    for (const [tileKey, tileData] of this.loadedTiles) {
      if (!tilesToLoad.has(tileKey)) {
        this.unloadTile(tileKey);
      }
    }
    
    // Load new tiles
    for (const tileKey of tilesToLoad) {
      if (!this.loadedTiles.has(tileKey) && !this.loadingQueue.includes(tileKey)) {
        this.loadTile(tileKey);
      }
    }
  }

  unloadTile(tileKey) {
    const tileData = this.loadedTiles.get(tileKey);
    if (!tileData) return;

    // Remove from scene
    this.scene.remove(tileData.group);
    
    // Dispose of resources
    this.disposeTileGroup(tileData.group);
    
    // Remove from tracking
    this.loadedTiles.delete(tileKey);
    
    console.log(`Tile ${tileKey} unloaded`);
  }

  disposeTileGroup(group) {
    // Recursively dispose of all objects in the group
    group.traverse(object => {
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
      
      if (object.dispose && typeof object.dispose === 'function') {
        object.dispose();
      }
    });
  }

  updateLODForLoadedTiles() {
    const cameraPosition = this.camera.position;
    
    // Update LOD for all loaded buildings across all tiles
    for (const [tileKey, tileData] of this.loadedTiles) {
      tileData.group.traverse(child => {
        if (child.userData && child.userData.lodData) {
          const distance = cameraPosition.distanceTo(child.position);
          const lodLevel = this.lodManager.getLODLevel(distance);
          
          // Update visibility based on LOD level
          if (child.userData.lodData.fullGeometryMesh) 
            child.userData.lodData.fullGeometryMesh.visible = false;
          if (child.userData.lodData.impostorMesh) 
            child.userData.lodData.impostorMesh.visible = false;
          
          switch (lodLevel) {
            case 'full':
              if (child.userData.lodData.fullGeometryMesh) 
                child.userData.lodData.fullGeometryMesh.visible = true;
              break;
            case 'imposter':
              if (child.userData.lodData.impostorMesh) 
                child.userData.lodData.impostorMesh.visible = true;
              else if (child.userData.lodData.fullGeometryMesh)
                child.userData.lodData.fullGeometryMesh.visible = true;
              break;
          }
        }
      });
    }
  }
  
  // Method to toggle visibility of city blocks
  setCityBlocksVisible(visible) {
    this.cityBlockGenerator.setVisible(visible);
  }
  
  // Method to dispose of the entire tile manager
  dispose() {
    // Clear all loaded tiles
    for (const [tileKey, tileData] of this.loadedTiles) {
      this.disposeTileGroup(tileData.group);
    }
    this.loadedTiles.clear();
    
    // Dispose of the city block generator
    this.cityBlockGenerator.dispose();
  }
}

// Make TileManager available globally
window.TileManager = TileManager;

// Export as default for ES6 module imports
export default TileManager;