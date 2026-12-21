/**
 * Generates TypeScript and Rust clients from the Codama IDL.
 */

import { renderVisitor as renderJavaScriptVisitor } from '@codama/renderers-js';
import { renderVisitor as renderRustVisitor } from '@codama/renderers-rust';
import { assertIsNode, bottomUpTransformerVisitor, createFromJson } from 'codama';
import fs from 'fs';
import path from 'path';

import { preserveConfigFiles } from './lib/utils';

const projectRoot = path.join(__dirname, '..');
const idlDir = path.join(projectRoot, 'idl');
const idl = fs.readFileSync(path.join(idlDir, 'crypto_primitives.json'), 'utf-8');
const rustClientsDir = path.join(projectRoot, 'clients', 'rust');
const typescriptClientsDir = path.join(projectRoot, 'clients', 'typescript');

async function main() {
    const codama = createFromJson(idl);

    // @codama/renderers-rust renders `instruction.accounts.length` unguarded in its CPI
    // template, which yields `NaN` for instructions without accounts (omitted from the IDL).
    codama.update(
        bottomUpTransformerVisitor([
            {
                select: '[instructionNode]',
                transform: node => {
                    assertIsNode(node, 'instructionNode');
                    return node.accounts ? node : { ...node, accounts: [] };
                },
            },
        ]),
    );

    const configPreserver = preserveConfigFiles(typescriptClientsDir, rustClientsDir);

    codama.accept(
        renderRustVisitor(rustClientsDir, {
            deleteFolderBeforeRendering: true,
            formatCode: true,
        }),
    );

    await codama.accept(
        renderJavaScriptVisitor(typescriptClientsDir, {
            deleteFolderBeforeRendering: true,
            formatCode: true,
            kitImportStrategy: 'rootOnly',
            syncPackageJson: false,
        }),
    );

    configPreserver.restore();

    console.log('Client generation complete!');
}

void main();
