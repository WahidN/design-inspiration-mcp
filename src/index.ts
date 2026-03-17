#!/usr/bin/env node
// src/index.ts
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { ZodError } from 'zod';

import { FindLayoutsInput, findLayouts } from './tools/find-layouts.js';
import { FindFontPairingsInput, findFontPairings } from './tools/find-font-pairings.js';
import { GetColorPalettesInput, getColorPalettes } from './tools/get-color-palettes.js';
import { StudyUIPatternsInput, studyUIPatterns } from './tools/study-ui-patterns.js';
import { AnalyzeReferenceInput, analyzeReference } from './tools/analyze-reference.js';

const server = new Server(
  { name: 'design-inspiration', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'find_layouts',
      description: 'Search for website layouts matching a description. Returns screenshots, summaries, and source URLs from top design aggregators.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Natural language description, e.g. "SaaS landing page with sticky pricing"' },
          section: { type: 'string', enum: ['hero', 'pricing', 'footer', 'nav', 'full-page'], description: 'Optional page section filter' },
          limit: { type: 'number', default: 5 },
          refresh: { type: 'boolean', default: false },
        },
        required: ['query'],
      },
    },
    {
      name: 'find_font_pairings',
      description: 'Find display + body font combinations used on real professionally designed websites.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Style/mood description, e.g. "editorial high contrast"' },
          base_font: { type: 'string', description: 'Find pairings for a font you already use, e.g. "Inter"' },
          limit: { type: 'number', default: 5 },
        },
        required: ['query'],
      },
    },
    {
      name: 'get_color_palettes',
      description: 'Browse color palettes extracted from professionally designed websites.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Description, e.g. "dark with warm accent"' },
          mood: { type: 'string', enum: ['dark', 'light', 'warm', 'cool', 'minimal'] },
          limit: { type: 'number', default: 5 },
        },
        required: ['query'],
      },
    },
    {
      name: 'study_ui_patterns',
      description: 'Study how top sites handle specific UI components like heroes, pricing tables, navbars, CTAs.',
      inputSchema: {
        type: 'object',
        properties: {
          pattern_type: { type: 'string', enum: ['hero', 'pricing', 'navbar', 'cta', 'footer', 'cards'] },
          query: { type: 'string', description: 'Additional filter, e.g. "comparison table"' },
          limit: { type: 'number', default: 5 },
        },
        required: ['pattern_type'],
      },
    },
    {
      name: 'analyze_reference',
      description: 'Deep analysis of any website URL — extracts colors, fonts, spacing, component inventory, and takes a screenshot.',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL to analyze' },
          refresh: { type: 'boolean', default: false, description: 'Force re-analysis even if cached' },
        },
        required: ['url'],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result: unknown;

    if (name === 'find_layouts') {
      result = await findLayouts(FindLayoutsInput.parse(args));
    } else if (name === 'find_font_pairings') {
      result = await findFontPairings(FindFontPairingsInput.parse(args));
    } else if (name === 'get_color_palettes') {
      result = await getColorPalettes(GetColorPalettesInput.parse(args));
    } else if (name === 'study_ui_patterns') {
      result = await studyUIPatterns(StudyUIPatternsInput.parse(args));
    } else if (name === 'analyze_reference') {
      result = await analyzeReference(AnalyzeReferenceInput.parse(args));
    } else {
      return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
    }

    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  } catch (err) {
    const message = err instanceof ZodError
      ? `Invalid input: ${err.errors.map(e => e.message).join(', ')}`
      : err instanceof Error ? err.message : String(err);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
