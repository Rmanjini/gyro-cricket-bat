Source of ../js/human3d.js (the 3D players).
Rebuild:  npm i three@0.170.0 esbuild@0.24.0   (in any folder, then point NODE_PATH at its node_modules)
          esbuild human3d.js --bundle --minify --format=iife --global-name=Human3D --loader:.fbx=binary --loader:.jpg=dataurl --outfile=../js/human3d.js
Human model: Microsoft Rocketbox avatar library, MIT licence (LICENSE.txt). 3D engine: three.js, MIT licence.
