// Sky implementation for Three.js city visualization
// Save this file as "sky.js" in your project folder

function initSky(scene, renderer, directionalLight) {
    // Add Sky object
    const sky = new Sky();
    sky.scale.setScalar(450000);
    scene.add(sky);
    
    // Sun position vector
    const sun = new THREE.Vector3();
    
    // Sky parameters
    const effectController = {
        turbidity: 10,
        rayleigh: 2.5,
        mieCoefficient: 0.005,
        mieDirectionalG: 0.8,
        elevation: 20,  // Sun height in degrees
        azimuth: 180,   // Sun rotation in degrees
        exposure: 0.5   // Brightness adjustment
    };
    
    // Function to update sky uniforms
    function updateSky() {
        const uniforms = sky.material.uniforms;
        uniforms['turbidity'].value = effectController.turbidity;
        uniforms['rayleigh'].value = effectController.rayleigh;
        uniforms['mieCoefficient'].value = effectController.mieCoefficient;
        uniforms['mieDirectionalG'].value = effectController.mieDirectionalG;
        
        // Calculate sun position from angles
        const phi = THREE.MathUtils.degToRad(90 - effectController.elevation);
        const theta = THREE.MathUtils.degToRad(effectController.azimuth);
        
        sun.setFromSphericalCoords(1, phi, theta);
        
        // Update sky sun position
        uniforms['sunPosition'].value.copy(sun);
        
        // Update directional light to match sun position
        if (directionalLight) {
            directionalLight.position.copy(sun).multiplyScalar(1000);
            
            // Adjust light color and intensity based on sun elevation
            if (effectController.elevation < 5) {
                // Sunset/sunrise colors
                directionalLight.color.setHSL(0.1, 0.7, 0.5);
                directionalLight.intensity = 0.5;
            } else if (effectController.elevation < 15) {
                // Low sun colors
                directionalLight.color.setHSL(0.1, 0.4, 0.6);
                directionalLight.intensity = 0.7;
            } else {
                // Daytime colors
                directionalLight.color.setHSL(0, 0, 1);
                directionalLight.intensity = 0.8;
            }
        }
        
        // Update renderer exposure
        renderer.toneMappingExposure = effectController.exposure;
    }
    
    // Function to animate sky for day/night cycle
    function animateSky(delta) {
        // Complete day/night cycle every 5 minutes (300 seconds)
        const cycleDuration = 300;
        
        // Update sun position
        effectController.azimuth += 0.1 * delta;
        
        // Create a slow-moving elevation cycle (0-90-0 degrees)
        const timeInCycle = (Date.now() / 1000) % cycleDuration;
        const elevationAngle = Math.sin(timeInCycle / cycleDuration * Math.PI) * 90;
        effectController.elevation = elevationAngle;
        
        // Update sky
        updateSky();
    }
    
    // Setup tone mapping for better visuals
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = effectController.exposure;
    
    // Initialize sky
    updateSky();
    
    // Return objects for later reference
    return {
        sky,
        sun,
        updateSky,
        effectController,
        animateSky
    };
}
