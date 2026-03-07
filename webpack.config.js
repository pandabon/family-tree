/* eslint-disable @typescript-eslint/no-var-requires */
'use strict';

const path = require('path');

/** @type {import('webpack').Configuration[]} */
module.exports = [
  // ── Extension host (Node.js) ──────────────────────────────────────────────
  {
    name: 'extension',
    target: 'node',
    entry: './src/extension.ts',
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: 'extension.js',
      libraryTarget: 'commonjs2',
    },
    externals: {
      vscode: 'commonjs vscode',
    },
    resolve: {
      extensions: ['.ts', '.js'],
    },
    module: {
      rules: [
        {
          test: /\.ts$/,
          loader: 'ts-loader',
          options: { configFile: 'tsconfig.json' },
          exclude: /node_modules/,
        },
      ],
    },
    devtool: 'source-map',
    infrastructureLogging: { level: 'log' },
  },

  // ── Webview (browser sandbox) ─────────────────────────────────────────────
  {
    name: 'webview',
    target: 'web',
    entry: './webview/main.ts',
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: 'webview.js',
    },
    resolve: {
      extensions: ['.ts', '.js'],
    },
    module: {
      rules: [
        {
          test: /\.ts$/,
          loader: 'ts-loader',
          options: { configFile: 'tsconfig.webview.json' },
          exclude: /node_modules/,
        },
      ],
    },
    devtool: 'source-map',
  },

  // ── Diff webview (browser sandbox) ───────────────────────────────────────
  {
    name: 'diff-webview',
    target: 'web',
    entry: './webview/diff-main.ts',
    output: {
      path: path.resolve(__dirname, 'dist'),
      filename: 'diff-webview.js',
    },
    resolve: {
      extensions: ['.ts', '.js'],
    },
    module: {
      rules: [
        {
          test: /\.ts$/,
          loader: 'ts-loader',
          options: { configFile: 'tsconfig.webview.json' },
          exclude: /node_modules/,
        },
      ],
    },
    devtool: 'source-map',
  },
];
