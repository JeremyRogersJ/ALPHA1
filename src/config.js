// config.js - Configuration settings for the game

// Default configuration values
const Config = {
    // Tile settings
    TILE_SIZE: 0.01, // in lat/lon degrees
    RENDER_DISTANCE: 5, // radius of tiles to keep loaded
    MAX_CONCURRENT_LOADS: 2,
    
    // LOD settings
    LOD_NEAR: 50,    // Distance in world units for full detail
    LOD_MEDIUM: 150, // Distance for simplified geometry
    LOD_FAR: 300,    // Distance for impostors
    
    // Performance settings
    MAX_BUILDING_INSTANCES_PER_MESH: 5000,
    
    // Camera settings
    WALK_SPEED: 50.0,
    FLY_SPEED: 100.0,
    
    // API settings
    OSM_API_URL: "https://overpass-api.de/api/interpreter",
    OSM_BACKUP_API_URL: "https://overpass.kumi.systems/api/interpreter",
    
    // Debug settings
    DEBUG_MODE: false,
    SHOW_STATS: true,
    
    // Coordinate system
    CENTER_LAT: -25.284238483707604,
    CENTER_LON: -57.56716371360101
};

// Make Config globally available
window.Config = Config;

console.log('⚙️ Configuration loaded');