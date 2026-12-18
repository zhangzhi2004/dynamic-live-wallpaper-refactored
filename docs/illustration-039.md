# 0.3.9 角色与景物原画

用内置 ImageGen 参照项目原有的角色和景物绘制透明图集。将同一角色的三组姿态按脚底或爪底对齐，保留原画的相对高度。壁纸按移动距离、停留时间和周围景物选取姿态。

| 图集 | 排布与内容 |
| --- | --- |
| [沙滩拾贝人](../prototype/assets/beach-comber-action.webp) · [面板图标](../prototype/assets/beach-comber-icon.webp) | 4 × 6，散步、迎风扶帽、弯腰拾贝和听海 |
| [枫林狐狸](../prototype/assets/maple-kit-action.webp) · [面板图标](../prototype/assets/maple-icons/kit.webp) | 4 × 6，迈步、嗅闻、扑叶、蹲坐和蜷睡 |
| [野兔与海龟](../prototype/assets/wildlife-poses.webp) | 4 × 2，野兔跳跃和海龟划水 |
| [草木和贝壳](../prototype/assets/nature-details.webp) | 3 × 3，野花、林下植物与贝壳 |

## 绘制提示词

### 拾贝人步态

参考图为`meadow-kite-boy-level-face.png` 和 `beach-straw-hat-walker.png`。

> Use case illustration-story. A production sprite sheet for an original animated coastal desktop wallpaper. Both images are STYLE and character design references only, first for the compact storybook proportions, second for the straw hat. Design a new, fully drawn little beachcomber, every pose FULL BODY from the tip of the hat down to both visible sandals. A child wearing a wide woven honey straw hat with a vermilion band and short red ribbon trailing left, dark chocolate bob haircut, a sea-teal sailor shirt with a creamy sailor collar, simple dark denim blue shorts, ochre sandal shoes, and a tiny coral crossbody shell-collecting satchel bouncing at the hip. Warm expressive eyes, tiny smile and peach cheeks. Gentle matte gouache and colored pencil on rough paper like the provided art, warm brown contours, broad patches of pigment, very clear readable silhouette even at 50 px. Single subject in eight sequential poses with identical costume, face, scale and body proportions. Facing to the RIGHT in a gently elevated near side view throughout.
> EXACTLY four columns and two rows on a landscape canvas. Eight evenly spaced invisible cells. Row 1 from left: near foot forward heel contact and opposite arm forward, near foot flat with far foot lifting, other foot passing with knee softly bent, other foot reaching forward and near heel rising. Row 2: far foot contacts heel with near arm ahead, far foot planted with near foot lifting behind, near foot passing with knee softly bent, final relaxed standing pose with both feet side by side looking down at a shell held in two hands. This is a calm seaside walk. Hands anatomically attached to arms at the shoulders, normal opposing arm and leg swing, two hands, two feet and no loose body parts, natural ankles. No running or leaping. Every hat and both feet fully visible in each pose. Align the bodies to center of each cell and the soles to a common ground level. Leave 12% transparent margin all around each figure INSIDE its own cell with clean gutters between. True transparent alpha outside all figures. No ground, no shadows, no words, no outlines around cells, no backdrop, no labels.

### 狐狸原画

参考图为`meadow-black-kitten.png` 和 `maple-fox.webp`。

> Use case illustration-story. Paint one beautiful production animation atlas of an original red fox kit for the maple forest of a desktop wallpaper. Images are style and silhouette references only. Reference one suggests simplified large-faced charm, hand-inked eyes, feel of painted fur and real paper grain. Reference two is the previous much plainer fox sheet, redesign its fox with richer russet and copper brushwork, rounded white cheeks and bib, warm pink inside two upright black-tipped ears, a small dark nose, big deep coffee eyes with a tiny warm glint, short chocolate socks on the four paws and a single sweeping very fluffy ivory-tipped tail. Small friendly intelligent face with a gentle lively expression. No clothing. Readable at 60 pixels. Matte cel-painted gouache, minimal warm colored pencil linework, subtle dry brush edges, warm upper left light with softly cooler shaded side. Natural animal proportions with a slightly oversized head. Consistent unobstructed side view facing RIGHT, tilted slightly towards the viewer in an elevated 3/4 view. One and the same little fox in exactly eight isolated poses.
> Layout landscape 2:1. EXACT FOUR COLUMNS by TWO ROWS of equal cells, normal clean transparent gutters with a clear 10% margin in EVERY cell, keep the fox at a consistent scale, body centered and paw baseline fixed, no ears or tails touching cell edges. Top row: a four-beat walk cycle. First has near front paw reaching forward and opposite rear paw forward, second near front supports under the body and far front is passing, third far front paw forward and near rear paw forward with near front paw back, fourth far front supports and near front is passing. Four anatomically correct legs with grounded staggered paws, subtle coordinated changes in the profile of the tail, no jumps. Bottom row: attentive standing, head lowered nose to ground sniffing with rump raised, sitting upright with tail wrapped around paws and curious head tilt, finally asleep curled in a ball nose tucked into its own creamy tail. All full body. No label, scenery, floor, sticker outline, white border, cast shadows, panels, arrows or text. True alpha transparency outside all eight silhouettes, matte pigment inside.

### 狐狸透明底

参考图为上一版狐狸原画。

> Background extraction only. Carefully remove the entire translucent white and cream paper background from this fox animation sheet and any cast shadows below and around the foxes. Return a transparent PNG with true clean zero alpha (0%) in all gaps and around every single fox. Preserve the exact same 8 foxes, original positions, all 4 walking poses on top and 4 different poses below, their detailed eyes, feet, ears, russet dry-brush texture and cream tail tips with opaque pigment. Exactly the same wide 2:1 canvas and four columns by two rows. Keep all eight silhouettes whole. No floor, no ambient haze, no white outline, no base plates or colored background. All clear space between foxes must be fully transparent, each fox is a separate cutout.

### 花草、菌菇与海螺

参考图为`meadow-painted-elements.png` 和 `maple-grove.webp`。

> Use case illustration-story. Paint a production sprite sheet of exactly nine separate small natural elements for a hand-painted desktop wallpaper. References are STYLE guides only, match the soft matte gouache and warm colored pencil edges of the little flowers and mushrooms in the first sheet, and the atmospheric olive and terracotta shades in the second. Square transparent PNG, precisely 3 equal columns by 3 equal rows, even empty transparent margins around each object. Each subject isolated at center of its own square, only 70% of cell width and height. Individual props that will be shown at 20–55 px each need distinct shapes, controlled outlines and broad, clear blocks of light from top left.
> TOP row from left: one asymmetrical low cluster of white daisies with ochre centers and fresh grass. One small lush clump of sky-blue cornflowers and lavender flower spikes with green leaves. A soft-edged clump of golden-orange poppies with two unopened buds, leaning to one side with long sage leaves.
> MIDDLE row, three woodland props: a cinnamon-brown bolete mushroom with a smaller companion and tiny grasses. Two golden chanterelle mushrooms with ruffled caps and green moss. A curling gold-green woodland fern with red berries beside a small blue-gray flat stone, elegant curved fronds.
> BOTTOM row, three different shells viewed from above: a single ivory and peach striped elongated spiral conch with a pink aperture. One single cool twilight-blue and ivory fan scallop with fluted edges. A single round golden-brown spiral moon snail shell with a cream lip.
> Absolutely transparent background with clear alpha everywhere except the painted objects themselves. Soft brush tooth inside each painting only. Keep edges of outer canvas empty, and clean clear margins between all 9 different cutouts. No UI, labels, text, frames, white outline, colored halos, shadows, gradient, visible grid, white matte, scenery or ground plane.

### 野兔和海龟

参考图为`meadow-painted-elements.png` 和 `beach-painted-elements.png`。

> Use case illustration-story, a single landscape RGBA production sprite atlas for an illustrated interactive wallpaper, 4 columns and 2 rows of equal square cells on an invisible grid. Use the two reference sheets for the style and identity of just their cream rabbit and olive turtle. Paint eight drawings as separate cutouts, four different rabbit key poses across row one and four poses of a sea turtle across row two. Clean contours with soft colored pencil, sweet simple dark bead eyes and warm matte gouache, subtle grain, luminous rim on the sunlit edge, smooth simplified anatomy with clear readable silhouettes. True fully transparent alpha background with no shadows or ground, no glow, no unrelated objects or props. Each cutout fully inside its own cell with clear 12% empty margin.
> Top row: the SAME little cream meadow bunny with rosy inner ears, white cottontail, tiny pink nose and warm cocoa lines facing RIGHT in near side view. 1. Sitting quietly with ears pricked up and forepaws together. 2. Crouched down low preparing to spring, soft ears tipped back and knees tucked under the body. 3. In mid-leap travelling right, ears flowing back, front paws reaching forward and long back feet extended behind, tail raised. 4. Touching down with front paws planted and hind legs tucked forward under the belly, both ears lifted. Same head and body size the whole time.
> Bottom row: one consistent little olive green sea turtle directly overhead, amber-gold rim of the shell, readable warm celadon scutes, light spot markings, head pointing straight UP in every pose, two short rear flippers, slim neck, a pair of strong broad front flippers. 1. Both front flippers reaching up and out towards the top corners. 2. Both extended sideways like wings. 3. Both angled back in a strong swimming stroke. 4. Both swept down and tucked close to shell. The shell stays the exact same shape and size and location, centered in its cell.
> Exactly eight distinct poses in 4x2, landscape 2:1. Avoid overlapping poses. No ambient color wash, labels, dividers, text, stickers, scenery, water, outlines outside the figures or plate. Use fully transparent background. Alpha zero in all gutters.

### 拾贝人停步动作

参考图为本页的拾贝人步态图。

> Illustration-story. Make a second production sprite sheet for the hand illustrated beach walker in the reference image. The new sheet contains EXACTLY EIGHT NEW FULL-BODY drawings of precisely the same little beachcomber, identical height and face, matching original honey straw hat with red band and trailing ribbons, chocolate-brown bob, sailor collar sea green shirt, little coral shell satchel at the hip, blue shorts, mustard sandals. Maintain the golden-brown linework and dry gouache texture. All eight poses fully visible, including entire hats, toes, soles. Keep the figure scale consistent between frames based on the SAME head size, all feet grounded at the same baseline. Four columns and two rows in a regular grid. Each object centered inside its own quadrant with clear alpha space all around, no design overlaps any other.
> Row one, four non-walking actions from left to right: 1) full body still standing in right-facing profile, both feet resting, arms relaxed down. 2) Full body facing front toward us, two feet standing slightly apart, holding hat brim gently with one hand, other hand by the satchel. 3) Full body back view, facing away, relaxed, left arm bent shading eyes, hat seen from behind. 4) Full body standing in right-facing profile, touched the brim of the hat with the right hand, looking out to sea.
> Row two shows sequentially the motion of collecting a pink scallop, all FOUR fully in side profile facing right with head looking down. 1) Standing and bending forward a little, eyes looking down, one hand reaching down. 2) Knees bent, crouching halfway with one arm reaching down. 3) Fully squatting on heels with one arm extended forward to touch a tiny pink clam shell by the toes. 4) Rising again from crouch, both hands hold a little pink scallop just above the knees. Keep the same anatomy and consistent hat size. No other objects.
> Fully transparent clean background, NO white, colored or grey paper, no checkerboard, zero alpha in all space between characters. No sand, scenery, shadows, trim lines, frame, text or grid. Output landscape 2:1.

### 狐狸休息动作

参考图为本页的狐狸透明底图。

> Illustration-story. Companion sprite animation sheet for the same red fox cub from this reference. Draw precisely the same warm painterly texture, copper red coat, cream bib, tiny dark chocolate socks, gleaming brown eyes, dark tipped ears, full sweeping tail with a white tip, identical proportions and head size. A new set of poses for turning, sitting and settling down. Keep it small and friendly. Exactly 4 equal columns × 2 equal rows with one complete centered fox per cell, all tails, tips of ears and paws fully inside their own cell with clear transparent gutters around each cutout. Landscape 2:1.
> Top row from left: 1) Standing diagonally to the right with its head turned towards the viewer, ears slightly attentive, one front paw lifted. 2) Looking right in full side view as it crouches down very slightly and tips the nose halfway down towards the ground between standing and sniffing. 3) Looking right, bottom being lowered towards sitting, hind knees bent halfway, front paws planted, tail curved low behind the rump. 4) Fully seated, head tilted lower and eyes closed, relaxed with tail curled around its paws.
> Bottom row from left: 1) Lying on belly like a sphinx facing RIGHT, head up, both paws ahead, tail curled by side. 2) Lying on belly almost asleep, chin resting on forepaws, ears relaxed. 3) Facing the viewer directly, on all four paws looking forward with tail visible around its haunch. 4) Standing facing away from us, seen from the back, tail curved over its flank.
> Each pose should be close in size to its equivalents in the attached reference. No special effects or other objects. Genuine completely transparent alpha background, no off-white paper, no groundplane, no cast shadows or lighting around the foxes. Zero alpha outside the individually painted silhouettes. No scenery, text, label, grid or drop shadows.

### 狐狸跃起扑落叶

参考图为前两组狐狸姿态拼成的 4 × 4 图集。

> Use case illustration-story. New hand-painted production keyframe atlas for the exact little red fox kit in the attached sprite reference. Continue the same illustration. Draw the same copper fox in EIGHT distinct sequential full body poses of a playful pounce towards the right; match the reference face, coat, natural body, warm auburn orange, creamy throat, dark chocolate legs, the very bushy ivory-tipped tail, pointed dark-tipped ears, black-brown shining eyes, dry gouache pigments. The fox faces RIGHT in a slightly elevated side profile in every pose. His gaze, posture and paw position should tell a continuous story of watching and jumping for an invisible floating leaf. DO NOT DRAW the leaf or any objects. Precisely ONE tail, four legs, two ears on each, visible separated paws wherever physically possible. Keep the head dimensions and body size consistent, about 32% of the cell width for the head. No foreshortening into camera.
> FORMAT landscape 2:1 transparent sprite atlas. Exactly FOUR equal COLUMNS by TWO equal ROWS, all 8 foxes centered in equal square cells, isolated on actual clean transparent alpha zero background. Generous gap between figures and keep outermost ears, tails and feet inside the image.
> TOP ROW from left to right, all 4 figures face RIGHT.
> 1. Alert standing on four paws, head raised, nose and gaze tilted HIGH diagonally up-right, curious.
> 2. Getting ready to spring. Ears forward, back low, hips high, hind paws tucked below the thighs, front legs bent, eyes watching up and right.
> 3. Takeoff. Toes of the hind legs still on ground, chest rises up-right, both forepaws reaching forward, tail stretched back to left.
> 4. Midair. Back arches gracefully upwards, both front paws reaching HIGH and forward toward the upper right in an adorable playful leap, hind legs trailing free in air, full tail extending left.
> BOTTOM ROW from left to right, all 4 figures face RIGHT.
> 5. Fond playful horizontal leap in midair, back straight, front paws stretched far forward reaching rightward, hind legs behind, tail extended.
> 6. Coming down, front paws extend downwards, rear legs still tucked in air, tail arcs up behind.
> 7. Landing on front paws, hind paws coming to earth beneath body, elbows bent low, tail curves up to balance.
> 8. Play bow. Rear high, two front paws low, reaching out on the ground in front of his nose with a delighted smile, looking down to the right.
> No shadow, no dust, no ground, no marks or labels or numbers, no scenery. No leaf or prop, no colored box, no grid lines, no paper background, NO checkerboard, NO opaque matte. Real alpha transparency please.

### 拾贝人扶帽与听海

参考图为前两组拾贝人姿态拼成的 4 × 4 图集。

> Use case illustration-story. As an animation artist create a companion sprite atlas of EIGHT NEW full-body keyframes for exactly the SAME hand-painted stylized child in the attached sprite sheet. Same chestnut bob, brown eyes, straw hat with red band and ribbon tails, sea green shirt with ivory sailor collar, blue shorts, mustard sandals, orange shoulder bag with a small scallop emblem on the left hip. Identical painterly face, gouache brushwork and pencil, warm natural lighting. All characters are STANDING completely STILL on flat feet, facing to the RIGHT in side profile as in the reference first row. Keep the full hat and sandals visible, do not crop any part of a figure. All eight should have identical proportions, head SIZE, body SIZE, and grounded foot positions. All variations are upper body gestures. Each figure isolated in enough empty space, no overlaps. The figure is about 87% as tall as a cell in every frame.
> Output a wide 2:1 transparent horizontal atlas of precisely 4 equal columns x 2 equal rows, one complete figure centered inside each equal grid cell. No visible grid.
> TOP ROW, 4 drawings, wind is blowing from the right. No seashell in hands in this row. Progression of the child holding onto their hat in a wind gust. LEFT to RIGHT:
> 1) Eyes forward, one arm just starting to raise towards the hat, elbow bent, hand below chin, other hand relaxed at the hip. Red ribbons gently lifting.
> 2) Fingertips holding down front hat brim, chin just slightly tucked, eyes open with a smile.
> 3) Both arms raised holding the brim steady, shoulders up and laughing with eyes CLOSED, leaning a little into the wind, hat ribbons and hair blowing left.
> 4) Wind settling. One hand still on brim, body upright, eyes back open looking far to the right at the sea, other hand resting by the bag.
> BOTTOM ROW, 4 drawings. NO wind. One SMALL ridged pink fan scallop seashell in hand in every bottom figure. The child lifts the scallop from chest height to their own ear to listen. LEFT to RIGHT:
> 5) Eyes focused on a pink scallop held in both hands near chest, same stance as the second row last frame of reference.
> 6) The visible hand has lifted the little pink shell up to cheek level, other hand lowering to chest, eyes looking forward.
> 7) Child holds the small pink scallop to the visible ear on side of the head with one hand, head tilted a little towards the scallop, gazing into distance. Other arm down.
> 8) Same tiny shell at the visible ear, eyes closed with content smile, listening peacefully.
> Every figure faces right, baseline identical within each row, two arms and legs, natural hands, no extra accessories or additional props. No sand, no water, no scenery, no ground, no shadows, no type, no lines. Clean true transparent background, zero alpha in all space outside the figures, no matte, no checkerboard.
