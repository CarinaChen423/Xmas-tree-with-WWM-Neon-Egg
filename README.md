Neon Egg PNG file:

八音窍PNG文件：
![Ornament 1](public/assets/aistudio/____1_______________217c28a2.png)


## 🚀 How to Recreate / 如何制作

### Step 1. Open Google AI Studio / 步骤一.打开谷歌AI Studio

Visit https://aistudio.google.com/  / 网址 https://aistudio.google.com/ 

### Step 2. Upload Assets / 步骤二.上传图片

Upload the ornament PNG images. 上传装饰物的PNG照片

### Step 3. Copy the Prompt / 步骤三.复制下面的指令

Copy the following prompt into Google AI Studio Build mode. / 复制下面的指令到谷歌AI Studio的Build模式

## 📋 Full AI Prompt

```
# Project: A Little Christmas Tree
## Interactive 3D Christmas Tree with Real-Time Hand Gesture Control

Build a complete, fully functional, visually immersive 3D Christmas tree web experience using React, TypeScript, Three.js and MediaPipe Hands.

This project is an interactive digital Christmas installation. Users should be able to control a beautiful pastel pink and lavender Christmas tree using natural hand gestures detected through their webcam.

The final experience should feel like a premium interactive digital art installation, with dreamy pastel aesthetics, holographic glass ornaments, floating particles and fluid animations.

IMPORTANT: This must be a working application, not a static mockup or a prerecorded animation.

---

# 1. VISUAL DESIGN AND ART DIRECTION

Create a large, elegant, fully 3D Christmas tree as the central element of the experience.

### Color palette

Use a sophisticated pastel color palette:

- Lavender purple
- Pastel pink
- Baby pink
- Icy blue
- Iridescent pearl white
- Holographic silver
- Soft violet gradients

Avoid traditional green Christmas tree colors.

### Christmas tree appearance

The Christmas tree should have:

- A recognizable triangular Christmas tree silhouette.
- Multiple fluffy, layered branches.
- Soft pastel lavender and pink foliage.
- Subtle pink and purple gradients.
- Clearly visible branch details and natural depth.
- Delicate sparkling fairy lights.
- A glowing but controlled holographic star on top.

The tree should look soft, elegant and magical, with a refined 3D appearance.

Do not make the entire tree pure white or excessively luminous.

### Background

Create a dreamy purple atmospheric environment:

- Soft lavender and violet gradient background.
- Tiny floating stars.
- Subtle sparkling particles.
- Delicate falling snow.
- Gentle atmospheric depth.
- A few distant glowing particles.

Keep the background darker than the Christmas tree so that the tree and its ornaments remain clearly visible.

---

# 2. CHRISTMAS ORNAMENTS — USE UPLOADED PNG REFERENCES

The uploaded ornament PNG images are the most important visual assets of this project.

Use the actual uploaded PNG files as the primary Christmas decorations.

Do not replace them with generic Christmas balls or ordinary spherical ornaments.

### Ornament appearance

Preserve the distinctive appearance of the reference objects:

- Translucent spherical structures.
- Pearlescent milky-white surfaces.
- Iridescent holographic reflections.
- Pastel pink, lavender, cyan and icy blue colors.
- Organic swirling patterns.
- Multiple rounded oval openings.
- Beautiful galaxy-like reflections visible through the openings.
- Glossy, sculptural, futuristic glass appearance.

### Asset implementation

- Load the original PNG assets using Three.js TextureLoader.
- Preserve transparency using alpha-enabled materials.
- Preserve the original image aspect ratio.
- Do not distort, recolor, whiten or crop the original artwork.
- Avoid excessive bloom that washes out the original textures.
- Display multiple ornaments in different sizes.
- Distribute them naturally throughout the tree.
- Use subtle rotation and floating animations.

If multiple PNG ornaments are provided, use them as different decorative assets.

If only one reference image is provided, reuse it at different scales and rotations.

The ornaments must be visually prominent and easily distinguishable from the tree branches.

The original reference artwork must remain recognizable.

### Additional decorations

Complement the main ornaments with:

- Tiny holographic stars.
- Transparent crystal droplets.
- Delicate pearl chains.
- Small glowing fairy lights.
- Floating glitter particles.

The reference-inspired ornaments must remain the dominant decorative elements.

---

# 3. LIGHTING AND EXPOSURE — VERY IMPORTANT

The scene must have balanced exposure and preserve the original pastel colors.

Avoid the common problem of an overexposed white Christmas tree.

### Tree lighting

- Keep the tree body at normal brightness.
- Use soft lavender ambient lighting.
- Add subtle pink rim lighting.
- Preserve branch textures and shadows.
- Maintain visible separation between individual branch layers.
- Use moderate emissive intensity.
- Avoid excessive white highlights.

### Ornament lighting

- Use controlled highlights to emphasize the holographic surfaces.
- Preserve the original PNG colors and transparency.
- Make the ornaments slightly more visually prominent than the tree foliage.
- Do not let bloom wash out the ornament details.

### Post-processing

Use Bloom and tone mapping carefully.

Recommended adjustments:

- Moderate bloom strength.
- Higher bloom threshold.
- Controlled exposure.
- Balanced highlights.
- Subtle ambient occlusion.
- Soft shadows.

Inspect the actual rendered scene and adjust the lighting if any area becomes pure white or loses its details.

### Visual hierarchy

1. Primary focus: Iridescent holographic ornaments.
2. Secondary focus: Pastel pink and lavender tree.
3. Background: Purple atmosphere and subtle stars.

The final result should look luminous but never overexposed.

---

# 4. REAL-TIME HAND GESTURE INTERACTION

Integrate MediaPipe Hands or MediaPipe Tasks Vision for real-time webcam hand tracking.

Use actual hand landmark detection and gesture classification.

Do not simulate hand gestures using mouse movements.

The webcam must work with a standard laptop camera.

### Gesture A — Open Palm

Detection:
- One hand with five fingers extended.

Interaction:
- Trigger an exploded Christmas tree animation.
- Ornaments detach from their original positions.
- Ornaments float outward into the surrounding space.
- Particles spread outward.
- Create a magical cosmic explosion effect.

The ornaments should maintain their original visual appearance during the animation.

### Gesture B — Closed Fist

Detection:
- Fingers curled into a closed fist.

Interaction:
- All floating ornaments return to their original positions.
- The Christmas tree reconstructs itself.
- Add a subtle magnetic attraction effect.
- Particles return to their original distribution.

### Gesture C — Pinch

Detection:
- Thumb and index finger brought together.

Interaction:
- Allow the user to select individual ornaments.
- Highlight the selected ornament.
- Zoom in smoothly.
- Display its original holographic details.
- Allow the user to release the ornament naturally.

### Gesture D — Horizontal Hand Movement

Interaction:
- Move the entire 3D Christmas tree horizontally.
- Rotate the scene smoothly according to hand movement.

### Gesture E — Vertical Hand Movement

Interaction:
- Adjust camera elevation or perspective.
- Make the transition smooth and responsive.

### Gesture F — Two-Hand Interaction

Interaction:
- Move both hands apart to zoom in or enlarge the scene.
- Move both hands closer together to zoom out or shrink the scene.

### Gesture recognition quality

- Implement gesture smoothing.
- Add debounce logic to prevent accidental triggering.
- Avoid rapid state switching.
- Use interpolation for smooth animations.
- Handle temporary hand tracking loss gracefully.

All gestures must work without requiring the user to touch the keyboard or mouse.

---

# 5. HIDDEN WEBCAM PREVIEW — PRIVACY AND RECORDING

IMPORTANT: The webcam must remain active for hand tracking, but the user's face must NEVER appear in the visible application interface.

This is essential because the experience will be recorded as a clean full-screen video.

### Requirements

- Keep the webcam stream active in the background.
- Keep MediaPipe connected to the webcam video stream.
- Completely hide the webcam preview from the visible interface.
- Do not display a webcam thumbnail.
- Do not display a floating camera window.
- Do not display picture-in-picture video.
- Do not render the user's face anywhere on the page.

Use a hidden or off-screen video element that remains accessible to MediaPipe.

Do not use display: none if it prevents video frame processing in the current implementation.

Keep the existing video processing pipeline running even when the preview is hidden.

The user must still be able to control all scene interactions using hand gestures.

### Camera permission handling

- Request webcam permission only after the user clicks the Enable Camera button.
- Show a small camera status indicator.
- Show whether hand tracking is active.
- Handle permission denial gracefully.
- Provide a clear way to disable the camera.

The webcam should be completely invisible in the final recording.

---

# 6. USER INTERFACE

Create a minimal, elegant interface that does not distract from the Christmas tree.

### Main title

A Little Christmas Dream

### Subtitle

Make a wish. Touch the magic.

### Interface elements

At the bottom of the screen, display a small gesture guide:

- Open Palm — Expand
- Closed Fist — Assemble
- Pinch — Explore
- Hand Movement — Rotate
- Two Hands — Zoom

Include:

- Enable Camera button.
- Camera connection indicator.
- Hand tracking status.
- A minimal loading indicator.

### Interface styling

- Minimalist design.
- Soft translucent panels.
- Subtle glassmorphism.
- Rounded corners.
- Pastel lavender and pink accents.
- Elegant typography.
- Smooth UI transitions.

The interface must not obstruct the tree.

Do not display the webcam preview.

Provide a clean presentation mode that hides all unnecessary UI elements while preserving gesture interaction.

---

# 7. FULLSCREEN PRESENTATION MODE

Create a dedicated fullscreen presentation experience.

Requirements:

- Fill the entire browser viewport.
- Hide unnecessary interface elements.
- Keep the Christmas tree centered.
- Preserve the original aspect ratios of ornaments.
- Support desktop screen resolutions.
- Avoid unwanted scrollbars.
- Maintain the full scene during browser fullscreen mode.

The presentation should be suitable for screen recording.

The final recording must show only the Christmas tree, its ornaments, particles and optional minimal interface elements.

Never include webcam footage.

---

# 8. ANIMATION AND PHYSICS

All animations must feel smooth, natural and premium.

Implement:

- Floating ornaments.
- Gentle continuous tree movement.
- Subtle ornament rotation.
- Particle movement.
- Soft sparkling effects.
- Smooth exploded-view transitions.
- Magnetic reconstruction animations.
- Spring-like motion.
- Smooth camera movement.
- Responsive gesture-based interactions.

Avoid abrupt jumps, excessive shaking or chaotic particle movement.

The exploded tree should feel like a carefully designed 3D art installation rather than random objects being scattered.

---

# 9. TECHNICAL STACK

Use the following technologies:

- React
- TypeScript
- Three.js
- React Three Fiber if appropriate
- MediaPipe Hands / MediaPipe Tasks Vision
- WebGL
- Custom shaders where useful
- Three.js post-processing

### Architecture

Organize the project into reusable components.

Suggested structure:

- ChristmasTree
- TreeBranches
- Ornament
- OrnamentManager
- ParticleSystem
- LightingSystem
- CameraController
- GestureRecognition
- WebcamManager
- UserInterface
- PresentationMode

Separate hand tracking logic from 3D rendering logic.

### Performance

- Optimize the rendering loop.
- Avoid unnecessary React re-renders.
- Reuse geometries and materials.
- Dispose of unused GPU resources.
- Clean up webcam streams when the camera is disabled.
- Handle component unmounting correctly.
- Optimize particle counts.
- Maintain smooth performance on normal desktop computers.

### Error handling

Implement:
- Webcam permission errors.
- MediaPipe loading errors.
- Camera initialization errors.
- Missing asset handling.
- WebGL compatibility checks.
- Loading and initialization states.

---

# 10. DEVELOPMENT AND DELIVERY REQUIREMENTS

Build the complete working application.

Do not stop after creating a visual mockup.

Do not leave placeholder buttons or simulated interactions.

Do not use fake webcam tracking.

Do not replace the uploaded ornament images with generic decorative spheres.

Do not remove the original PNG transparency.

Do not overexpose the Christmas tree.

Do not display the webcam preview.

Before completing the project, verify:

1. The Christmas tree has normal exposure and visible branch details.
2. The uploaded PNG ornaments retain their original appearance.
3. The ornaments are the main decorative focus.
4. The open-palm gesture triggers the exploded view.
5. The closed-fist gesture reconstructs the tree.
6. Pinch interaction selects and explores ornaments.
7. Horizontal hand movement rotates the tree.
8. Two-hand interaction controls zoom.
9. Hand tracking continues working while the webcam preview is hidden.
10. No webcam footage appears in the final presentation.
11. Fullscreen mode works correctly.
12. The application runs without critical console errors.

If any feature is not working, fix it before declaring the application complete.

The final experience should be a beautiful, immersive, fully interactive pastel pink and lavender Christmas installation controlled entirely by natural hand gestures. ```

