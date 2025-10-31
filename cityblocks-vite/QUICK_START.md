# Quick Start Guide - City Blocks with Vite & Martinez

## Installation Steps

1. **Extract the project:**
   ```bash
   cd "C:\Users\Jerem\Desktop\CODE\mcpfolders\Data Runners\Examples\Drawn road + sidewalks"
   # Extract cityblocks-vite.tar.gz here
   ```

2. **Navigate to project:**
   ```bash
   cd cityblocks-vite
   ```

3. **Install dependencies:**
   ```bash
   npm install
   ```
   
   This will install:
   - three (3D rendering)
   - martinez-polygon-clipping (boolean operations)
   - @turf/buffer (road offsetting)
   - @turf/helpers (GeoJSON utilities)
   - vite (build tool)

4. **Run the development server:**
   ```bash
   npm run dev
   ```
   
   This will start a dev server at `http://localhost:3000` and open it in your browser.

## Project Structure

```
cityblocks-vite/
├── src/
│   ├── main.js                              # Main application entry
│   ├── city_block_foundation_generator.js   # Martinez implementation
│   └── road_texture_renderer.js             # Road texture rendering
├── index.html                               # HTML template
├── package.json                             # Dependencies
├── vite.config.js                          # Vite configuration
└── README.md                               # Documentation
```

## How the Martinez Implementation Works

### 1. **Block Boundaries** (grid-based initially):
```javascript
findBlockBoundaries() creates a grid of potential city blocks
```

### 2. **Road Buffering**:
```javascript
// Each road is buffered to its actual width
const roadWidth = getRoadWidth(highway_type, lanes);
const buffered = buffer(roadLineString, roadWidth / 2000, { units: 'kilometers' });
```

### 3. **Boolean Difference** (the key part):
```javascript
// Start with full block
let resultPolygon = [[blockPolygon]];

// Subtract each road from the block
roads.forEach(road => {
    const roadPolygon = bufferRoad(road);
    resultPolygon = martinez.diff(resultPolygon, roadPolygon);
});
```

### 4. **Extrusion**:
```javascript
// The result is a polygon with holes where roads cut through
// This gets extruded to create the 3D foundation mesh
createBlockFoundationMartinez(resultPolygon);
```

## Customization

### Adjust road widths:
Edit `getRoadWidth()` in `city_block_foundation_generator.js`:
```javascript
const widthMap = {
    motorway: 14,    // meters
    primary: 10,
    secondary: 8,
    residential: 6,
    // ... etc
};
```

### Change block grid size:
Edit `findBlockBoundaries()`:
```javascript
const gridSize = 0.005; // ~500m blocks (in degrees)
```

### Adjust foundation height:
Edit `createBlockFoundationMartinez()`:
```javascript
const foundationHeight = 0.20; // 20cm
```

## Troubleshooting

### If you see errors about martinez or turf:
```bash
npm install martinez-polygon-clipping @turf/buffer @turf/helpers
```

### If Vite won't start:
```bash
npm install -D vite
```

### If Three.js is missing:
```bash
npm install three
```

## Next Steps

### Better block detection:
The current implementation uses a simple grid. For real city blocks, you'd want to:
1. Build a graph of road intersections
2. Find minimal cycles in the graph
3. Use those cycles as block boundaries

### Multiple polygon support:
The Martinez result can be a MultiPolygon if roads create complex cuts. The current code handles this in `createBlockFoundationMartinez()` by iterating through each polygon.

### Building footprint subtraction:
You can extend this to also subtract building footprints from blocks:
```javascript
// After cutting out roads, also cut out buildings
buildings.forEach(building => {
    resultPolygon = martinez.diff(resultPolygon, buildingPolygon);
});
```

## Controls

- **Mouse drag**: Rotate camera
- **Mouse wheel**: Zoom in/out
- **Right panel**: Toggle visibility of blocks, buildings, roads
- **Presets**: Quick load Asunción, New York, Paris, or Tokyo