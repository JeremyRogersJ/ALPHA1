# City Block Foundation Generator - Technical Documentation

## Overview
The City Block Foundation Generator creates realistic city blocks by analyzing road networks from OpenStreetMap data. It generates sidewalk foundations and curbs that follow the natural shape of city blocks formed by intersecting streets.

## Key Improvements in the New Version

### 1. **Proper Intersection-Based Approach**
Instead of using a grid-based flood-fill algorithm, the improved version:
- Finds actual intersection points between offset road lines
- Builds a graph of connected segments
- Traces closed loops to form city blocks

### 2. **Road Network Analysis**
```javascript
buildRoadNetwork(osmData) {
    // Creates a comprehensive network structure with:
    // - Node map with connections
    // - Segment list with relationships
    // - Intersection identification (3+ connections)
}
```

### 3. **Offset Line Generation**
The system creates parallel lines offset from road centerlines:
- Calculates perpendicular vectors for each road segment
- Creates left and right offset lines at specified distance (sidewalk width)
- Adjusts for latitude-based coordinate distortion

### 4. **Intersection Detection**
```javascript
getLineIntersection(p1, p2, p3, p4) {
    // Uses parametric line intersection formula
    // Returns exact intersection point or null
    // Validates intersection is within both segments
}
```

### 5. **Graph-Based Block Finding**
The algorithm builds an intersection graph and finds closed loops:
1. Create nodes at all line intersections
2. Connect nodes along segments
3. Use BFS to find smallest closed loops
4. Validate loops as proper city blocks

## Algorithm Workflow

### Phase 1: Data Processing
1. **Extract Road Network**: Filter OSM ways for actual roads (exclude footpaths)
2. **Identify Intersections**: Find nodes with 3+ connections
3. **Create Segments**: Build list of road segments with metadata

### Phase 2: Offset Generation
1. **Calculate Offsets**: Create parallel lines at sidewalk distance
2. **Maintain Relationships**: Track which offset belongs to which road
3. **Handle Corners**: Properly handle acute and obtuse angles

### Phase 3: Block Detection
1. **Find Intersections**: Detect where offset lines intersect
2. **Build Graph**: Create connectivity graph of intersections
3. **Find Loops**: Use graph traversal to find closed polygons
4. **Validate Blocks**: Check area, convexity, and bounds

### Phase 4: 3D Generation
1. **Create Foundation**: Extrude polygon to create sidewalk
2. **Add Curbs**: Generate raised edges along perimeter
3. **Apply Materials**: Add concrete-like textures
4. **Optimize Geometry**: Merge where possible for performance

## Configuration Parameters

```javascript
config = {
    sidewalkWidth: 6,        // Distance from road center to sidewalk edge
    curbHeight: 0.15,        // Height of curb above sidewalk
    foundationHeight: 0.20,  // Total height of sidewalk foundation
    minBlockArea: 500,       // Minimum valid block area (m²)
    maxBlockArea: 50000      // Maximum valid block area (m²)
}
```

## Validation Rules

### Valid City Block Criteria:
1. **Closed Loop**: Must form a complete polygon
2. **Minimum Vertices**: At least 3 points
3. **Area Constraints**: Between min and max area thresholds
4. **Within Bounds**: All vertices within map boundaries
5. **Reasonable Shape**: No extremely acute angles (< 30°)

## Coordinate System

The system uses a local Cartesian coordinate system:
- **Latitude to Z**: `(lat - centerLat) * 110540`
- **Longitude to X**: `(lon - centerLon) * 111320 * cos(centerLat)`
- **Height as Y**: Standard Three.js Y-up convention

## Performance Optimizations

1. **Spatial Indexing**: Use key-based lookup for intersection points
2. **Tolerance Grouping**: Merge nearby points within tolerance
3. **Early Termination**: Stop searching once valid loop found
4. **Geometry Instancing**: Share geometry for similar features
5. **LOD System**: Reduce detail for distant blocks (optional)

## Common Issues and Solutions

### Problem: Missing Blocks
**Cause**: Offset lines not intersecting properly
**Solution**: Adjust tolerance values and ensure proper offset calculation

### Problem: Irregular Shapes
**Cause**: Complex road intersections creating concave polygons
**Solution**: Implement convexity check and polygon simplification

### Problem: Overlapping Blocks
**Cause**: Multiple valid loops in same area
**Solution**: Track visited nodes and skip redundant loops

### Problem: Performance Issues
**Cause**: Too many intersection checks
**Solution**: Implement spatial partitioning or quadtree

## Usage Example

```javascript
// Initialize generator
const blockGenerator = new CityBlockFoundationGenerator(scene);

// Set coordinate center
const bounds = {
    minLat: -25.27,
    maxLat: -25.25,
    minLon: -57.58,
    maxLon: -57.56
};

// Generate blocks from OSM data
const blockCount = blockGenerator.generateCityBlocks(osmData, bounds);

// Access generated blocks
blockGenerator.cityBlocks.forEach(block => {
    console.log(`Block area: ${block.area} m²`);
    console.log(`Vertices: ${block.polygon.length}`);
});
```

## Future Enhancements

1. **Building Footprints**: Extract building shapes as holes in blocks
2. **Terrain Support**: Adjust foundation height based on elevation
3. **Traffic Islands**: Detect and generate median strips
4. **Parking Areas**: Identify and differently style parking zones
5. **Green Spaces**: Add parks and plaza detection
6. **Procedural Details**: Add drains, utility covers, street furniture
7. **Material Variation**: Different textures for different zones
8. **Subdivision**: Split large blocks into smaller parcels

## Mathematical Foundations

### Line Intersection Formula
```
Given lines: L1(t) = P1 + t(P2-P1) and L2(u) = P3 + u(P4-P3)
Intersection occurs when L1(t) = L2(u)

Solution:
t = ((P1-P3) × (P3-P4)) / ((P1-P2) × (P3-P4))
u = -((P1-P2) × (P1-P3)) / ((P1-P2) × (P3-P4))

Valid intersection: 0 ≤ t ≤ 1 and 0 ≤ u ≤ 1
```

### Polygon Area (Shoelace Formula)
```
Area = |Σ(x[i] * y[i+1] - x[i+1] * y[i])| / 2
```

### Angle Between Vectors
```
angle = atan2(det, dot)
where:
  dot = v1·v2 = v1.x*v2.x + v1.y*v2.y
  det = v1×v2 = v1.x*v2.y - v1.y*v2.x
```

## Debug Visualization

For debugging the algorithm:
1. **Draw Offset Lines**: Visualize offset road segments
2. **Mark Intersections**: Show detected intersection points
3. **Number Blocks**: Label each generated block
4. **Color by Area**: Use gradient to show block sizes
5. **Highlight Errors**: Mark invalid or problematic areas

## Integration with Other Systems

The city block generator can be integrated with:
- **Building Generators**: Place buildings within blocks
- **Traffic Systems**: Use road network for vehicle paths
- **Pedestrian AI**: Navigate using sidewalk networks
- **Utility Systems**: Place infrastructure along streets
- **Vegetation**: Add trees and greenery to blocks

## License and Attribution

When using OpenStreetMap data:
- Include attribution: "© OpenStreetMap contributors"
- Respect ODbL license requirements
- Consider Overpass API rate limits