# ALPHA1 Game Fixes - Step by Step Guide

## Fix 1: Road Texture Rendering (Match cityblock-vite)

### Step 1.1: Update Road Texture Renderer
Replace the road rendering in `road-texture-renderer.js` with proper road styles:

```javascript
// In road-texture-renderer.js, update the clear() method:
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
```

### Step 1.2: Fix Road Drawing Styles
```javascript
// Update roadStyles in drawRoads():
const roadStyles = {
    motorway: { width: 18, color: '#505050', outline: '#303030' },
    trunk: { width: 16, color: '#505050', outline: '#303030' },
    primary: { width: 14, color: '#585858', outline: '#383838' },
    secondary: { width: 12, color: '#585858', outline: '#383838' },
    tertiary: { width: 10, color: '#606060', outline: '#404040' },
    residential: { width: 8, color: '#686868', outline: '#484848' },
    service: { width: 6, color: '#707070', outline: '#505050' }
};
```

---

## Fix 2: Flip Map to Match Real North Direction

### Step 2.1: Update Coordinate Conversion Functions
In `city-block-foundation-generator-improved.js`:

```javascript
// Fix the coordinate conversion to match real world orientation
lonToX(lon) {
    if (!this.bounds) {
        return lon * 100000;
    }
    const lonRange = this.bounds.maxLon - this.bounds.minLon;
    const normalizedX = (lon - this.bounds.minLon) / lonRange;
    // FIXED: Don't flip X axis
    return (normalizedX - 0.5) * 2000;
}

latToZ(lat) {
    if (!this.bounds) {
        return -lat * 100000;
    }
    const latRange = this.bounds.maxLat - this.bounds.minLat;
    const normalizedZ = (lat - this.bounds.minLat) / latRange;
    // FIXED: Flip Z axis properly for north orientation
    return (normalizedZ - 0.5) * 2000; // Remove the inversion
}
```

### Step 2.2: Update GPS Conversion in game.js
```javascript
// In game-simple.js or game.js, update GPSRelativePosition:
window.GPSRelativePosition = function(lonLat, centerLonLat) {
    const x = (lonLat[0] - centerLonLat[0]) * 100000;
    const z = (lonLat[1] - centerLonLat[1]) * 100000; // Remove negative sign
    return [x, z];
};
```

---

## Fix 3: Restore Third-Person Camera from ALPHA0

### Step 3.1: Camera Initialization Position
In the character initialization:

```javascript
function initCharacter() {
    // ... character loading code ...
    
    character.load().then(() => {
        // Set initial camera position behind character
        camera.position.set(0, 8, -12); // ALPHA0 position
        orbitControls.target.set(0, 2, 0);
        orbitControls.minDistance = 4;
        orbitControls.maxDistance = 15; // Closer max distance
        orbitControls.maxPolarAngle = Math.PI / 2 - 0.1;
        orbitControls.update();
        
        // Initialize third-person camera with proper offset
        if (typeof ThirdPersonCamera !== 'undefined') {
            window.thirdPersonCamera = new ThirdPersonCamera(camera, character);
            window.thirdPersonCamera.setActive(true);
            // Set proper offset
            window.thirdPersonCamera.offset = new THREE.Vector3(0, 8, -12);
        }
    });
}
```

---

## Fix 4: Restore ALPHA0 Keyboard Controls

### Step 4.1: Add All Missing Hotkeys
Add these keyboard handlers to match ALPHA0:

```javascript
// In keyboard event handler, add all ALPHA0 keys:
document.addEventListener('keydown', (event) => {
    switch (event.code) {
        // ... existing WASD controls ...
        
        case 'KeyT': // Toggle third-person camera
            if (window.thirdPersonCamera) {
                window.thirdPersonCamera.setActive(!window.thirdPersonCamera.active);
                console.log(`🎮 Third person camera: ${window.thirdPersonCamera.active ? 'ON' : 'OFF'}`);
            }
            break;
            
        case 'KeyV': // Toggle player camera view
            if (playerCameraView) {
                playerCameraView.toggle();
                console.log(`🎥 Player view ${playerCameraView.enabled ? 'ON' : 'OFF'}`);
            }
            break;
            
        case 'KeyM': // Toggle stats display
            if (statsDisplay) {
                statsDisplay.toggle();
                console.log('📊 Stats display toggled');
            }
            break;
            
        case 'KeyG': // Toggle GUI
            if (guiContainer) {
                guiContainer.toggle();
                console.log('GUI toggled');
            }
            break;
            
        case 'KeyO': // Toggle frustum culling
            if (frustumCullingSystem) {
                frustumCullingSystem.toggleCulling();
                console.log(`🔍 Frustum culling ${frustumCullingSystem.enabled ? 'ON' : 'OFF'}`);
            }
            break;
            
        case 'KeyY': // Toggle three-perf
            const perfElement = document.querySelector('.three-perf');
            if (perfElement) {
                perfElement.style.display = perfElement.style.display === 'none' ? 'block' : 'none';
            }
            break;
            
        case 'KeyC': // Debug camera mode
            debugCameraMode = !debugCameraMode;
            console.log(`🎮 Debug Camera ${debugCameraMode ? 'ON' : 'OFF'}`);
            break;
            
        case 'KeyF': // Toggle camera helper
            if (mainCameraHelper) {
                mainCameraHelper.visible = !mainCameraHelper.visible;
                console.log(`📷 Camera helper ${mainCameraHelper.visible ? 'ON' : 'OFF'}`);
            }
            break;
    }
});
```

---

## Fix 5: Add Buildings to Minimap Compass

### Step 5.1: Update Navigation System
In `navigation.js` or where the compass is rendered:

```javascript
// Add building markers to compass
function updateCompassWithBuildings() {
    if (!window.buildingGroup) return;
    
    const compass = document.querySelector('.compass-container');
    if (!compass) return;
    
    // Clear old markers
    const oldMarkers = compass.querySelectorAll('.building-marker');
    oldMarkers.forEach(m => m.remove());
    
    // Add building dots
    window.buildingGroup.children.forEach((building, index) => {
        if (index > 50) return; // Limit to 50 buildings for performance
        
        const marker = document.createElement('div');
        marker.className = 'building-marker';
        marker.style.cssText = `
            position: absolute;
            width: 2px;
            height: 2px;
            background: #666;
            border-radius: 50%;
            transform: translate(-50%, -50%);
        `;
        
        // Calculate position relative to player
        const relX = building.position.x - character.position.x;
        const relZ = building.position.z - character.position.z;
        
        // Scale to compass size (assuming 100px radius)
        const scale = 0.1; // Adjust this to fit your compass
        const compassX = 50 + (relX * scale);
        const compassY = 50 + (relZ * scale);
        
        marker.style.left = `${compassX}%`;
        marker.style.top = `${compassY}%`;
        
        compass.appendChild(marker);
    });
}

// Call this in the animation loop
function animate() {
    // ... existing code ...
    
    // Update compass with buildings
    if (frameCount % 10 === 0) { // Update every 10 frames
        updateCompassWithBuildings();
    }
}
```

### Step 5.2: Style the Compass
Add CSS for the minimap compass:

```css
.compass-container {
    position: fixed;
    bottom: 20px;
    left: 20px;
    width: 150px;
    height: 150px;
    background: rgba(0, 0, 0, 0.5);
    border: 2px solid #fff;
    border-radius: 50%;
    overflow: hidden;
}

.building-marker {
    position: absolute;
    width: 3px;
    height: 3px;
    background: #888;
    border: 1px solid #444;
}

.player-marker {
    position: absolute;
    width: 6px;
    height: 6px;
    background: #ff0000;
    border: 2px solid #fff;
    border-radius: 50%;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    z-index: 10;
}
```

---

## Implementation Order

1. **First**: Fix coordinate system (Step 2) - This affects everything else
2. **Second**: Fix road textures (Step 1) - Visual improvement
3. **Third**: Restore camera (Step 3) - Gameplay feel
4. **Fourth**: Restore keyboard controls (Step 4) - Full functionality
5. **Fifth**: Add minimap buildings (Step 5) - Enhanced navigation

## Testing Checklist

- [ ] Roads render with proper texture and colors
- [ ] Map orientation matches real-world north
- [ ] Camera follows character at correct distance/angle
- [ ] All ALPHA0 keyboard shortcuts work
- [ ] Buildings appear as dots on minimap compass
- [ ] Character moves in correct direction relative to map

## Quick Debug Commands

```javascript
// Test coordinate system
console.log('Camera:', camera.position);
console.log('Character:', character.position);
console.log('North is:', camera.rotation.y === 0 ? 'correct' : 'rotated');

// Test visibility
cityBlockGenerator.blockGroup.visible = true;
buildingGroup.visible = true;

// Reset camera
camera.position.set(0, 8, -12);
orbitControls.target.set(0, 2, 0);
orbitControls.update();
```