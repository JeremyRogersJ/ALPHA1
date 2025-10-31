# City Blocks with Vite

This project visualizes city blocks from OpenStreetMap data using Three.js, with sidewalks generated using the Martinez-Rueda polygon clipping algorithm.

## Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Run development server:**
   ```bash
   npm run dev
   ```

3. **Build for production:**
   ```bash
   npm run build
   ```

## Features

- Real-time city block generation from OSM data
- Martinez-Rueda boolean operations to cut out road areas from blocks
- Procedural sidewalk/foundation generation
- Interactive 3D visualization with Three.js
- Shadow mapping and realistic materials

## How It Works

1. Fetches OSM data for roads and buildings
2. Creates initial block boundaries (grid-based for now)
3. Uses Turf.js to buffer road centerlines by road width
4. Uses Martinez polygon clipping to subtract road polygons from blocks
5. The remaining polygon is extruded to create 3D city block foundations
6. Buildings are placed on top of the foundations

## Dependencies

- **three**: 3D rendering engine
- **martinez-polygon-clipping**: Boolean operations on polygons
- **@turf/buffer**: Buffer (offset) geometry operations
- **@turf/helpers**: GeoJSON helper functions
- **vite**: Build tool and dev server