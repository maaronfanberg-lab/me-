# LOOM Fluid — visible fluid removed (2026-12-04)
Alex's verdict after seeing the backdrop, silk and Fluid view: the look is unwanted ("eyeball soup"; disliked the white/red
colouring and the shapes). Removed from the app: the backdrop and its glow control, the Silk layer and its controls, the
Fluid view (from the view list and from Flow), the Currents preset, and the Show / Silk colour rows.
The fluid still runs and stirs the machine (the 2-frame worker pipeline, regrid and resize fixes stay).
Check (tools/loom-fluid/nofluid.py): 80 s of Flow showed views Slingshot and Weave, never Fluid. Glow and silk stayed unset,
no fluid-related chips, no errors, min brightness 0.021. Speed was in line with the pre-silk version under the same test (16.5 vs 18.9 fps).
