import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import RoadTextureRenderer from './road_texture_renderer.js';
import CityBlockFoundationGenerator from './city_block_foundation_generator.js';
import StoplightGenerator from './stoplight_generator.js';

class CityBlockRenderer {
    constructor() {
        this.initScene();
        this.initStats();
        this.setupFileInput(); // <-- This was being called but method was missing!
    }
    
    initScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x87CEEB);
        this.scene.fog = new THREE.Fog(0xcccccc, 200, 2000);
        
        this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 5000);
        this.camera.position.set(200, 200, 200);
        
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        
        document.getElementById('canvas-container').appendChild(this.renderer.domElement);
        
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.maxPolarAngle = Math.PI / 2.2;
        
        this.buildingGroup = new THREE.Group();
        this.buildingGroup.name = 'buildings';
        this.scene.add(this.buildingGroup);
        
        this.groundGroup = new THREE.Group();
        this.groundGroup.name = 'ground';
        this.scene.add(this.groundGroup);

        this.axesHelper = new THREE.AxesHelper(100);
        this.scene.add(this.axesHelper);

        this.setupLighting();
    }
    
    setupLighting() {
        const ambient = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambient);
        
        this.sun = new THREE.DirectionalLight(0xffeb99, 1.0);
        this.sun.position.set(150, 200, 100);
        this.sun.castShadow = true;
        
        this.sun.shadow.camera.left = -400;
        this.sun.shadow.camera.right = 400;
        this.sun.shadow.camera.top = 400;
        this.sun.shadow.camera.bottom = -400;
        this.sun.shadow.camera.near = 1;
        this.sun.shadow.camera.far = 1000;
        this.sun.shadow.mapSize.width = 2048;
        this.sun.shadow.mapSize.height = 2048;
        this.sun.shadow.bias = -0.0005;
        
        this.scene.add(this.sun);
    }
    
    initStats() {
        this.clock = new THREE.Clock();
        this.frameTime = 0;
        this.frameCount = 0;
        
        this.stats = {
            blocks: 0,
            buildings: 0,
            meshes: 0,
            triangles: 0
        };
    }
    
    // THIS METHOD WAS MISSING!
    setupFileInput() {
        const fileInput = document.getElementById('osmFileInput');
        if (!fileInput) {
            console.warn('File input element not found - file loading won\'t work');
            return;
        }
        
        fileInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            try {
                document.getElementById('loading').style.display = 'flex';
                document.getElementById('info-panel').style.display = 'none';
                
                console.log('📁 Loading OSM file:', file.name);
                const text = await file.text();
                const parser = new DOMParser();
                const xmlDoc = parser.parseFromString(text, 'text/xml');
                
                // Check for XML parsing errors
                const parseError = xmlDoc.querySelector('parsererror');
                if (parseError) {
                    throw new Error('Invalid OSM XML file');
                }
                
                const osmData = this.convertOSMXMLtoJSON(xmlDoc);
                
                // Calculate bounds from the loaded data
                const bounds = this.calculateBoundsFromData(osmData);
                this.bounds = bounds;
                
                const centerLat = (bounds.minLat + bounds.maxLat) / 2;
                const centerLon = (bounds.minLon + bounds.maxLon) / 2;
                
                console.log('📍 Bounds:', bounds);
                console.log('📍 Center:', centerLat, centerLon);
                
                // Clear existing scene
                this.clearScene();
                
                // Process the OSM data
                const processedData = await this.processOSMData(osmData);
                
                // Setup road texture
                this.roadRenderer = new RoadTextureRenderer(2048, 2048, bounds);
                this.roadRenderer.drawRoads(processedData);
                const ground = this.roadRenderer.createGroundMesh(1000, centerLat, centerLon);
                this.groundGroup.add(ground);
                
                // Generate blocks
                this.blockGenerator = new CityBlockFoundationGenerator(this.scene);
                this.stats.blocks = this.blockGenerator.generateCityBlocks(processedData, bounds);
                
                // Generate stoplights
                if (document.getElementById('show-stoplights').checked) {
                    this.stoplightGenerator = new StoplightGenerator(this.scene);
                    const stoplightCount = this.stoplightGenerator.generateStoplights(processedData, centerLat, centerLon);
                    console.log(`Generated ${stoplightCount} stoplights`);
                }
                
                // Generate buildings
                this.stats.buildings = this.generateBuildings(processedData, centerLat, centerLon);
                this.updateStats();
                
                document.getElementById('loading').style.display = 'none';
                document.getElementById('info-panel').style.display = 'block';
                document.getElementById('controls').style.display = 'block';
                
                console.log('✓ Successfully loaded and rendered OSM file');
            } catch (error) {
                console.error('❌ Failed to load OSM file:', error);
                alert('Failed to load OSM file: ' + error.message);
                document.getElementById('loading').style.display = 'none';
            }
        });
    }
    
    // THIS METHOD WAS MISSING!
    calculateBoundsFromData(osmData) {
        let minLat = Infinity, maxLat = -Infinity;
        let minLon = Infinity, maxLon = -Infinity;
        
        osmData.elements.forEach(element => {
            if (element.geometry) {
                element.geometry.forEach(point => {
                    minLat = Math.min(minLat, point.lat);
                    maxLat = Math.max(maxLat, point.lat);
                    minLon = Math.min(minLon, point.lon);
                    maxLon = Math.max(maxLon, point.lon);
                });
            }
        });
        
        // Add a small padding to avoid edge artifacts
        const latPadding = (maxLat - minLat) * 0.05;
        const lonPadding = (maxLon - minLon) * 0.05;
        
        return { 
            minLat: minLat - latPadding, 
            maxLat: maxLat + latPadding, 
            minLon: minLon - lonPadding, 
            maxLon: maxLon + lonPadding 
        };
    }
    
    // THIS METHOD WAS MISSING!
    parseTags(element) {
        const tags = {};
        element.querySelectorAll('tag').forEach(tag => {
            tags[tag.getAttribute('k')] = tag.getAttribute('v');
        });
        return tags;
    }
    
    async initialize(lat, lon, size) {
        document.getElementById('loading').style.display = 'flex';
        document.getElementById('info-panel').style.display = 'none';
        document.getElementById('controls').style.display = 'none';
        
        this.clearScene();
        
        const halfSize = size / 2;
        const bounds = {
            minLat: lat - halfSize / 110,
            maxLat: lat + halfSize / 110,
            minLon: lon - halfSize / (110 * Math.cos(lat * Math.PI / 180)),
            maxLon: lon + halfSize / (110 * Math.cos(lat * Math.PI / 180))
        };
        
        this.bounds = bounds;

        const osmData = await this.loadOSMData(bounds);
        
        this.roadRenderer = new RoadTextureRenderer(2048, 2048, bounds);
        this.roadRenderer.drawRoads(osmData);
        const ground = this.roadRenderer.createGroundMesh(1000, lat, lon);
        this.groundGroup.add(ground);
        
        this.blockGenerator = new CityBlockFoundationGenerator(this.scene, bounds);
        
        this.stats.blocks = this.blockGenerator.generateCityBlocks(osmData, bounds);
        
        // Stoplight generation
        if (document.getElementById('show-stoplights').checked) {
            this.stoplightGenerator = new StoplightGenerator(this.scene);
            const stoplightCount = this.stoplightGenerator.generateStoplights(osmData, lat, lon);
            console.log(`Generated ${stoplightCount} stoplights`);
        }
        
        this.stats.buildings = this.generateBuildings(osmData, lat, lon);
        
        this.updateStats();
        
        document.getElementById('loading').style.display = 'none';
        document.getElementById('info-panel').style.display = 'block';
        document.getElementById('controls').style.display = 'block';
    }
    
    async loadOSMData(bounds) {
        const query = `
            [out:json][timeout:30];
            (
                way["building"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
                way["highway"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
                relation["building"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
            );
            out geom;
        `;
        
        try {
            console.log('Attempting to fetch from Overpass API...');
            const response = await fetch('https://overpass-api.de/api/interpreter', {
                method: 'POST',
                body: query
            });
            
            if (!response.ok) throw new Error('API error');
            
            const data = await response.json();
            console.log('✓ Successfully loaded from Overpass API');
            return this.processOSMData(data);
        } catch (error) {
            console.log('⚠ Overpass API failed:', error.message);
            
            try {
                console.log('Attempting to load local OSM data...');
                // Try both uppercase and lowercase 'data' folder
                let localData;
                try {
                    localData = await this.loadLocalOSMData('Data/map.osm');
                } catch {
                    localData = await this.loadLocalOSMData('data/map.osm');
                }
                console.log('✓ Successfully loaded from local file');
                return localData;
            } catch (localError) {
                console.log('⚠ Local OSM data failed:', localError.message);
                console.log('Falling back to procedural generation...');
                return this.generateProceduralCity(bounds);
            }
        }
    }

    async loadLocalOSMData(filepath = '.data/map.osm') {
        try {
            console.log(`  → Trying to fetch: ${filepath}`);
            const response = await fetch(filepath);
            if (!response.ok) throw new Error(`HTTP ${response.status}: ${filepath}`);
            
            const xmlText = await response.text();
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
            
            // Check for parse errors
            const parseError = xmlDoc.querySelector('parsererror');
            if (parseError) {
                throw new Error('XML parsing error');
            }
            
            // Convert OSM XML to Overpass JSON format
            const osmData = this.convertOSMXMLtoJSON(xmlDoc);
            // CRITICAL FIX: Process the data to convert { elements } to { ways, nodes }
            return this.processOSMData(osmData);
        } catch (error) {
            console.error('Failed to load local OSM data:', error);
            throw error;
        }
    }

    convertOSMXMLtoJSON(xmlDoc) {
        const elements = [];
        
        // Process nodes
        const nodes = {};
        xmlDoc.querySelectorAll('node').forEach(node => {
            const id = node.getAttribute('id');
            nodes[id] = {
                id: id,
                lat: parseFloat(node.getAttribute('lat')),
                lon: parseFloat(node.getAttribute('lon')),
                tags: this.parseTags(node)
            };
        });
        
        // Process ways
        xmlDoc.querySelectorAll('way').forEach(way => {
            const wayData = {
                type: 'way',
                id: way.getAttribute('id'),
                nodes: [],
                geometry: [],
                tags: this.parseTags(way)
            };
            
            // Get node refs and build geometry
            way.querySelectorAll('nd').forEach(nd => {
                const nodeId = nd.getAttribute('ref');
                wayData.nodes.push(nodeId);
                
                if (nodes[nodeId]) {
                    wayData.geometry.push({
                        lat: nodes[nodeId].lat,
                        lon: nodes[nodeId].lon
                    });
                }
            });
            
            elements.push(wayData);
        });
        
        // Process relations
        xmlDoc.querySelectorAll('relation').forEach(relation => {
            const relData = {
                type: 'relation',
                id: relation.getAttribute('id'),
                members: [],
                tags: this.parseTags(relation)
            };
            
            relation.querySelectorAll('member').forEach(member => {
                const memberData = {
                    type: member.getAttribute('type'),
                    ref: member.getAttribute('ref'),
                    role: member.getAttribute('role')
                };
                
                // If it's a way member, get its geometry
                if (memberData.type === 'way') {
                    const wayElement = elements.find(el => 
                        el.type === 'way' && el.id === memberData.ref
                    );
                    if (wayElement) {
                        memberData.geometry = wayElement.geometry;
                    }
                }
                
                relData.members.push(memberData);
            });
            
            elements.push(relData);
        });
        
        return { elements };
    }
    
    processOSMData(data) {
        const ways = [];
        const nodes = {};
        
        // Validate input
        if (!data || !data.elements || !Array.isArray(data.elements)) {
            console.warn('Invalid OSM data structure, returning empty result');
            return { ways: [], nodes: {} };
        }
        
        data.elements.forEach(element => {
            if (element.type === 'way') {
                const way = {
                    id: element.id,
                    tags: element.tags || {},
                    nodes: element.geometry || element.nodes?.map(nodeId => {
                        return nodes[nodeId] || { lat: 0, lon: 0 };
                    }) || []
                };
                ways.push(way);
            } else if (element.type === 'node') {
                nodes[element.id] = {
                    lat: element.lat,
                    lon: element.lon
                };
            } else if (element.type === 'relation' && element.tags?.building) {
                element.members.forEach(member => {
                    if (member.geometry) {
                        ways.push({
                            id: `relation_${element.id}_${member.ref}`,
                            tags: element.tags,
                            nodes: member.geometry
                        });
                    }
                });
            }
        });
        
        console.log(`Processed OSM data: ${ways.length} ways, ${Object.keys(nodes).length} nodes`);
        return { ways, nodes };
    }
    
    generateProceduralCity(bounds) {
        const ways = [];
        const gridSize = 0.003;
        
        for (let lat = bounds.minLat; lat <= bounds.maxLat; lat += gridSize) {
            ways.push({
                id: `proc_h_${lat}`,
                tags: { highway: Math.abs(lat - bounds.minLat) <= gridSize * 2 ? 'primary' : 'residential', lanes: '2' },
                nodes: [
                    { lat: lat, lon: bounds.minLon },
                    { lat: lat, lon: bounds.maxLon }
                ]
            });
        }
        
        for (let lon = bounds.minLon; lon <= bounds.maxLon; lon += gridSize) {
            const i = Math.round((lon - bounds.minLon) / gridSize);
            ways.push({
                id: `proc_v_${lon}`,
                tags: { highway: Math.abs(i) <= 2 ? 'primary' : 'residential', lanes: '2' },
                nodes: [
                    { lat: bounds.minLat, lon: lon },
                    { lat: bounds.maxLat, lon: lon }
                ]
            });
        }
        
        return { ways, nodes: {} };
    }
    
    generateBuildings(osmData, centerLat, centerLon) {
        let count = 0;
        const materials = [
            new THREE.MeshLambertMaterial({ color: 0x808080 }),
            new THREE.MeshLambertMaterial({ color: 0x909090 }),
            new THREE.MeshLambertMaterial({ color: 0x707070 }),
            new THREE.MeshLambertMaterial({ color: 0xa0a0a0 })
        ];
        
        const lonToX = (lon) => {
            const lonRange = this.bounds.maxLon - this.bounds.minLon;
            const normalized = (lon - this.bounds.minLon) / lonRange;
            return (normalized - 0.5) * 1000;
        };
        
        const latToZ = (lat) => {
            const latRange = this.bounds.maxLat - this.bounds.minLat;
            const normalized = (lat - this.bounds.minLat) / latRange;
            return (0.5 - normalized) * 1000;
        };
        
        osmData.ways.filter(way => way.tags?.building).forEach(way => {
            if (way.nodes.length < 4) return;
            
            const shape = new THREE.Shape();
            way.nodes.forEach((node, i) => {
                const x = lonToX(node.lon);
                const z = latToZ(node.lat);
                
                if (i === 0) {
                    shape.moveTo(x, -z);
                } else {
                    shape.lineTo(x, -z);
                }
            });
            shape.closePath();
            
            const levels = parseInt(way.tags['building:levels']) || 3;
            const height = levels * 3.5;
            
            const geometry = new THREE.ExtrudeGeometry(shape, {
                depth: height,
                bevelEnabled: true,
                bevelThickness: 0.1,
                bevelSize: 0.1,
                bevelSegments: 1
            });
            geometry.rotateX(-Math.PI / 2);
            
            const material = materials[count % materials.length];
            const building = new THREE.Mesh(geometry, material);
            building.position.y = 0.25;
            building.castShadow = true;
            building.receiveShadow = true;
            
            this.buildingGroup.add(building);
            count++;
        });
        
        return count;
    }
    
    clearScene() {
        [this.buildingGroup, this.groundGroup].forEach(group => {
            while(group.children.length > 0) {
                const child = group.children[0];
                if (child.geometry) child.geometry.dispose();
                if (child.material) {
                    if (Array.isArray(child.material)) {
                        child.material.forEach(mat => mat.dispose());
                    } else {
                        child.material.dispose();
                    }
                }
                group.remove(child);
            }
        });
        
        if (this.blockGenerator) {
            this.blockGenerator.blockGroup.clear();
        }
        
        if (this.stoplightGenerator) {
            this.stoplightGenerator.dispose();
        }
    }
    
    updateStats() {
        let meshCount = 0;
        let triangles = 0;
        
        this.scene.traverse((object) => {
            if (object.isMesh) {
                meshCount++;
                const geom = object.geometry;
                if (geom.index) {
                    triangles += geom.index.count / 3;
                } else if (geom.attributes?.position) {
                    triangles += geom.attributes.position.count / 3;
                }
            }
        });
        
        this.stats.meshes = meshCount;
        this.stats.triangles = Math.floor(triangles);
        
        document.getElementById('mesh-count').textContent = meshCount.toLocaleString();
        document.getElementById('triangle-count').textContent = this.stats.triangles.toLocaleString();
        document.getElementById('building-count').textContent = this.stats.buildings;
        document.getElementById('block-count').textContent = this.stats.blocks;
        document.getElementById('foundation-area').textContent = 
            Math.floor(this.blockGenerator?.getTotalArea() || 0).toLocaleString() + ' m²';
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        this.controls.update();
        
        const delta = this.clock.getDelta();
        if (this.stoplightGenerator) {
            this.stoplightGenerator.update(delta);
        }
        
        this.renderer.render(this.scene, this.camera);
        
        this.frameTime += delta;
        this.frameCount++;
        
        if (this.frameTime >= 1.0) {
            const fps = Math.round(this.frameCount / this.frameTime);
            document.getElementById('fps-value').textContent = fps;
            document.getElementById('fps').textContent = fps;
            document.getElementById('draw-calls').textContent = this.renderer.info.render.calls;
            this.frameCount = 0;
            this.frameTime = 0;
        }
    }
    
    resize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
}

// Initialize app
const app = new CityBlockRenderer();

// Global functions
window.loadArea = async () => {
    const lat = parseFloat(document.getElementById('lat').value);
    const lon = parseFloat(document.getElementById('lon').value);
    const size = parseFloat(document.getElementById('size').value);
    await app.initialize(lat, lon, size);
};

window.loadLocation = async (lat, lon, size) => {
    document.getElementById('lat').value = lat;
    document.getElementById('lon').value = lon;
    document.getElementById('size').value = size;
    await loadArea();
};

// Event listeners
document.getElementById('show-blocks').addEventListener('change', (e) => {
    if (app.blockGenerator) {
        app.blockGenerator.setVisible(e.target.checked);
    }
});

document.getElementById('show-buildings').addEventListener('change', (e) => {
    app.buildingGroup.visible = e.target.checked;
});

document.getElementById('show-roads').addEventListener('change', (e) => {
    app.groundGroup.visible = e.target.checked;
});

document.getElementById('show-stoplights').addEventListener('change', (e) => {
    if (app.stoplightGenerator) {
        app.stoplightGenerator.setVisible(e.target.checked);
    }
});

document.getElementById('wireframe').addEventListener('change', (e) => {
    app.scene.traverse((object) => {
        if (object.isMesh && object.material) {
            object.material.wireframe = e.target.checked;
        }
    });
});

document.getElementById('shadows').addEventListener('change', (e) => {
    app.renderer.shadowMap.enabled = e.target.checked;
    app.sun.castShadow = e.target.checked;
});

document.getElementById('minimize-controls').addEventListener('click', () => {
    const content = document.getElementById('controls-content');
    const button = document.getElementById('minimize-controls');
    if (content.style.display === 'none') {
        content.style.display = 'block';
        button.textContent = '−';
    } else {
        content.style.display = 'none';
        button.textContent = '+';
    }
});

window.addEventListener('resize', () => app.resize());

// Start
(async () => {
    await loadLocation(-25.283856667680535, -57.5664926590052, 1.0);
    app.animate();
})();