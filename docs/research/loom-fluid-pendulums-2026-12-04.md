# LOOM Fluid — pendulums removable (2026-12-04)
Request: "get rid of the pendulum and let's watch the formula shape and make the turbulence". Alex chose both options.
Pendulums chip: Chain (as before) | Striker (triple pendulum removed; default) | None (striker swing removed too).
- Without the chain, the cart moves on its own force (symplectic Euler), the polytope wall loses its third coordinate,
  kicks, the chaos band and tip stirring are off, and heat counts no chain energy.
- The angle φ becomes the turn the fluid gives each copy: dφ/dt = ω/2 at its tracer (material line rotation;
  Batchelor 1967, An Introduction to Fluid Dynamics, §2.3). The Slingshot view shows the striker arm (Striker) or the
  fluid-turned arm (None), drawn as in the original LOOM.
- The swarm stirs the fluid with striker spin ω (×2.24) or cart velocity v (×15.7). Gains = rms(chain Lz)/rms(source)
  = 2.200/0.984 and 2.200/0.140, measured over 400 frames, so stirring keeps the chain's strength.
- Controls with no effect in a mode are hidden (Triple pendulum group and chain stirring without the chain; striker
  mass, Cardano length, release angle and swing→circulation in None). The Chain view is hidden and Flow skips it.
Checks: Chain mode bit-identical to the previous engine (0/172,800 ink values). The UI chips switch modes, hidden rows
are correct, no errors, never black (min brightness 0.028). Fluid rms ω at frame 600: Striker 1.07, None 1.16.
Headless speed: Striker 33–41 fps and None 43 fps, vs Chain 19. Phone not measured.
Gate: Alex approves the look before anything further.
