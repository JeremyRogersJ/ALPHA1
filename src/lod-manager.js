// lod-manager.js - Implements an LOD system with imposter rendering for distant buildings

class LODManager {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.impostorCache = new Map(); // Cache for generated impostors
    this.buildingLODThresholds = {
      near: 50,    // Distance in world units for full detail
      medium: 150, // Distance for simplified geometry
      far: 300     // Distance for impostors
    };
    
    // Materials for different building types (matching the existing Buildings.js)
    this.materials = {
      residential: new THREE.MeshLambertMaterial({ color: 0x00FF00 }), // Bright green
      commercial: new THREE.MeshLambertMaterial({ color: 0x32CD32 }), // Lime green
      industrial: new THREE.MeshLambertMaterial({ color: 0x228B22 }), // Forest green
      office: new THREE.MeshLambertMaterial({ color: 0x00FA9A }), // Medium spring green
      retail: new THREE.MeshLambertMaterial({ color: 0x3CB371 }), // Medium sea green
      apartment: new THREE.MeshLambertMaterial({ color: 0x2E8B57 }), // Sea green
      hotel: new THREE.MeshLambertMaterial({ color: 0x00FF7F }), // Spring green
      public: new THREE.MeshLambertMaterial({ color: 0x90EE90 }), // Light green
      generic: new THREE.MeshLambertMaterial({ color: 0x008000 }) // Green default
    };
  }

  // Create an impostor from a building geometry
  async createImpostorFromBuilding(buildingGeometry, buildingId) {
    if (this.impostorCache.has(buildingId)) {
      return this.impostorCache.get(buildingId);
    }

    // For now, we'll create a simple textured impostor using the building's bounding box
    // In a full implementation, this would render the geometry from multiple angles to create an atlas
    const boundingBox = new THREE.Box3().setFromObject(new THREE.Mesh(buildingGeometry));
    const size = new THREE.Vector3();
    boundingBox.getSize(size);
    
    // Create a billboard impostor for the building
    const impostorMaterial = new THREE.MeshBasicMaterial({
      color: 0x008000, // Green to match material system
      transparent: true,
      opacity: 0.8
    });
    
    const impostorGeometry = new THREE.PlaneGeometry(size.x, size.y);
    const impostorMesh = new THREE.Mesh(impostorGeometry, impostorMaterial);
    
    // Make it always face the camera
    impostorMesh.billboard = true;
    impostorMesh.visible = false;
    
    this.impostorCache.set(buildingId, {
      impostorMesh: impostorMesh
    });
    
    return {
      impostorMesh: impostorMesh
    };
  }

  // Determine LOD level based on distance
  getLODLevel(distance) {
    if (distance < this.buildingLODThresholds.near) {
      return 'full'; // Full geometry with textures
    } else if (distance < this.buildingLODThresholds.medium) {
      return 'simplified'; // Simplified geometry or lower poly model
    } else if (distance < this.buildingLODThresholds.far) {
      return 'imposter'; // Use impostor for distant buildings
    } else {
      return 'cull'; // Don't render at all
    }
  }

  // Update building visibility based on LOD
  updateBuildingLOD(cameraPosition, buildings) {
    buildings.forEach(building => {
      const distance = cameraPosition.distanceTo(building.position);
      const lodLevel = this.getLODLevel(distance);
      
      // Hide all LOD representations initially
      if (building.fullGeometryMesh) building.fullGeometryMesh.visible = false;
      if (building.simplifiedMesh) building.simplifiedMesh.visible = false;
      if (building.impostorMesh) building.impostorMesh.visible = false;
      
      // Show appropriate LOD
      switch (lodLevel) {
        case 'full':
          if (building.fullGeometryMesh) building.fullGeometryMesh.visible = true;
          break;
        case 'simplified':
          if (building.simplifiedMesh) building.simplifiedMesh.visible = true;
          else if (building.fullGeometryMesh) building.fullGeometryMesh.visible = true;
          break;
        case 'imposter':
          if (building.impostorMesh) building.impostorMesh.visible = true;
          else if (building.simplifiedMesh) building.simplifiedMesh.visible = true;
          else if (building.fullGeometryMesh) building.fullGeometryMesh.visible = true;
          break;
        case 'cull':
          // All representations are already hidden
          break;
      }
    });
  }
}

// Modified createBuildingMesh function to support LOD (for compatibility with existing code)
function createBuildingMeshWithLOD(building, index, lodManager) {
  // Create the full geometry building using the same method as in Buildings.js
  const shape = new THREE.Shape();
  shape.moveTo(building.coords[0].x, building.coords[0].z);
  
  for (let i = 1; i < building.coords.length; i++) {
    shape.lineTo(building.coords[i].x, building.coords[i].z);
  }
  shape.lineTo(building.coords[0].x, building.coords[0].z);
  
  // Set height
  const height = building.height || (5 + Math.random() * 25);
  
  // Create full detail geometry
  const fullGeometry = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: height,
    bevelEnabled: false
  });
  
  // Choose material based on type or random color
  let material;
  const buildingType = building.type ? building.type.toLowerCase() : 'generic';

  // Check if we have a specific material for this type
  if (lodManager.materials[buildingType]) {
    material = lodManager.materials[buildingType];
  } else {
    // Use generic material
    material = lodManager.materials.generic;
  }
  
  const mesh = new THREE.Mesh(fullGeometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.buildingId = building.id;
  
  // Store for LOD management
  mesh.userData.lodData = {
    buildingId: building.id,
    position: building.center,
    fullGeometryMesh: mesh
  };
  
  // Create impostor in background for distant use
  setTimeout(async () => {
    const impostor = await lodManager.createImpostorFromBuilding(fullGeometry, building.id);
    if (impostor && impostor.impostorMesh) {
      impostor.impostorMesh.visible = false;
      mesh.userData.lodData.impostorMesh = impostor.impostorMesh;
      // Add impostor to scene
      mesh.parent.add(impostor.impostorMesh);
      impostor.impostorMesh.position.copy(mesh.position);
    }
  }, 0);
  
  return mesh;
}

// Make LODManager available globally
window.LODManager = LODManager;
window.createBuildingMeshWithLOD = createBuildingMeshWithLOD;