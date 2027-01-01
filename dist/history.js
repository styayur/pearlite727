// One bounded undo/redo implementation shared by independent workspaces.
// A failed command never publishes or remembers its private working copy.
export class History {
  constructor(scene,command) {this.command=command;this.scene=scene;this.recycled=null;this.past=[];this.future=[]}
  get previous(){return this.past.at(-1)?.scene??null}
  remember(stack){
    stack.push({scene:this.scene,recycled:this.recycled});
    if(stack.length>8) stack.shift();
  }
  run(action,p) {
    const next=structuredClone(this.scene);
    const id=this.command(next,action,p);
    this.remember(this.past);this.future.length=0;this.scene=next;
    return id;
  }
  restore(scene) {this.remember(this.past);this.future.length=0;this.scene=scene;this.recycled=null}
  undo() {
    if (!this.previous) throw Error('还没有可撤销的加工或场景操作');
    this.remember(this.future);
    Object.assign(this,this.past.pop());
  }
  redo() {
    if(!this.future.length)throw Error('还没有可重做的操作');
    this.remember(this.past);
    Object.assign(this,this.future.pop());
  }
}
