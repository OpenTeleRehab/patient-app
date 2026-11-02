const { IOSConfig, withDangerousMod, withMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const IMAGE_NAME = 'SplashScreenHILogo';
const VIEW_ID = 'HI-Logo-View';
// Same size and gap as SplashView's logo (src/components/animated-icon.tsx), so the hand-over doesn't jump
const WIDTH = 40;
const HEIGHT = 50;
const BOTTOM_MARGIN = 10;

const withHiLogoImageSet = (config, { image }) =>
  withDangerousMod(config, [
    'ios',
    (config) => {
      const sourceRoot = IOSConfig.Paths.getSourceRoot(config.modRequest.projectRoot);
      const imageSetDir = path.join(sourceRoot, 'Images.xcassets', `${IMAGE_NAME}.imageset`);
      const source = path.join(config.modRequest.projectRoot, image);

      fs.rmSync(imageSetDir, { force: true, recursive: true });
      fs.mkdirSync(imageSetDir, { recursive: true });

      // The 640×806 source is drawn at 40×50 pt, sharp at every scale
      const images = ['1x', '2x', '3x'].map((scale) => {
        const filename = scale === '1x' ? 'image.png' : `image@${scale}.png`;

        fs.copyFileSync(source, path.join(imageSetDir, filename));

        return { filename, idiom: 'universal', scale };
      });

      fs.writeFileSync(
        path.join(imageSetDir, 'Contents.json'),
        JSON.stringify({ images, info: { author: 'expo', version: 1 } }, null, 2),
      );

      return config;
    },
  ]);

const withId = (items, item) => [...(items ?? []).filter((existing) => existing.$.id !== item.$.id), item];

// Must be listed before expo-splash-screen in app.json: its storyboard provider has to be the last mod added, and an
// earlier mod's action runs after its own, which resets the constraints and resource images this adds to
const withHiLogoStoryboard = (config) =>
  withMod(config, {
    platform: 'ios',
    mod: 'splashScreenStoryboard',
    action: (config) => {
      const document = config.modResults.document;
      const view = document.scenes[0].scene[0].objects[0].viewController[0].view[0];
      const container = view.$.id;
      const safeArea = view.viewLayoutGuide?.find((guide) => guide.$.key === 'safeArea')?.$.id;

      if (!safeArea) {
        throw new Error('with-ios-splash-hi-logo: the splash storyboard has no safe area layout guide');
      }

      view.subviews[0].imageView = withId(view.subviews[0].imageView, {
        $: {
          id: VIEW_ID,
          userLabel: IMAGE_NAME,
          image: IMAGE_NAME,
          contentMode: 'scaleAspectFit',
          clipsSubviews: true,
          userInteractionEnabled: false,
          translatesAutoresizingMaskIntoConstraints: false,
        },
        rect: [{ $: { key: 'frame', x: 0, y: 0, width: WIDTH, height: HEIGHT } }],
        constraints: [
          {
            constraint: [
              { $: { firstAttribute: 'width', constant: WIDTH, id: 'HI-Logo-Width' } },
              { $: { firstAttribute: 'height', constant: HEIGHT, id: 'HI-Logo-Height' } },
            ],
          },
        ],
      });

      view.constraints ??= [{ constraint: [] }];
      view.constraints[0].constraint = withId(
        withId(view.constraints[0].constraint, {
          $: {
            firstItem: VIEW_ID,
            firstAttribute: 'centerX',
            secondItem: container,
            secondAttribute: 'centerX',
            id: 'HI-Logo-CenterX',
          },
        }),
        {
          $: {
            firstItem: safeArea,
            firstAttribute: 'bottom',
            secondItem: VIEW_ID,
            secondAttribute: 'bottom',
            constant: BOTTOM_MARGIN,
            id: 'HI-Logo-Bottom',
          },
        },
      );

      const resources = document.resources[0];

      resources.image = [
        ...(resources.image ?? []).filter((image) => image.$.name !== IMAGE_NAME),
        { $: { name: IMAGE_NAME, width: WIDTH, height: HEIGHT } },
      ];

      return config;
    },
  });

module.exports = (config, props = { image: './assets/images/hi-logo.png' }) =>
  withHiLogoStoryboard(withHiLogoImageSet(config, props));
