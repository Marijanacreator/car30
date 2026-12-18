import { defineConfig } from 'astro/config';
import {pricingDevelopmentBridge} from './scripts/pricing-dev.mjs';
export default defineConfig({ output: 'static', trailingSlash: 'always', vite:{plugins:[pricingDevelopmentBridge()]} });
