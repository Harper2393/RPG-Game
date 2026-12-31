const fs=require('fs');
const p='tests/twilight_overhaul.test.ts';
let s=fs.readFileSync(p,'utf8');
const start=s.indexOf('    try {\n      expect(shell.hasWebGL).toBe(true);');
const end=s.indexOf('    } finally {', start);
const newb = "    try {\n      expect(shell.hasWebGL).toBe(true);\n\n      expect(composerInstances.length).toBe(0);\n      expect(bloomInstances.length).toBe(0);\n\n      cw = 1001;\n      ch = 501;\n      shell.resize();\n\n      shell.render(16);\n      expect(rendererCalls.render).toBe(1);\n\n      const lostEvent = new Event('webglcontextlost', { cancelable: true });\n      canvas.dispatchEvent(lostEvent);\n      expect(lostEvent.defaultPrevented).toBe(true);\n\n      expect(() => shell.render(16)).not.toThrow();\n      expect(rendererCalls.render).toBe(1);\n\n      lastRendererInstance!.shadowMap.needsUpdate = false;\n      expect(() => canvas.dispatchEvent(new Event('webglcontextrestored'))).not.toThrow();\n      expect(lastRendererInstance!.shadowMap.needsUpdate).toBe(true);\n\n      shell.render(16);\n      expect(rendererCalls.render).toBe(2);\n\n      shell.dispose();\n      const removedEvents = removeListenerSpy.mock.calls.map((c) => c[0]);\n      expect(removedEvents).toContain('webglcontextlost');\n      expect(removedEvents).toContain('webglcontextrestored');\n    } finally {\n";
s=s.slice(0,start)+newb+s.slice(end);
fs.writeFileSync(p,s);
console.log('done');
