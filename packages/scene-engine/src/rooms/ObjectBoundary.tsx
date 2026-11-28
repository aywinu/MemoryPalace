import { Component, type ReactNode } from 'react';
import { TextSprite } from '../labels/TextSprite';

/** R3F-safe fallback: never creates a DOM/React root inside the canvas. */
export class ObjectBoundary extends Component<{ children: ReactNode; name: string; position?: [number, number, number] }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    return this.state.failed ? <group position={this.props.position}>
      <mesh position={[0, 0.3, 0]}><octahedronGeometry args={[0.3]} /><meshStandardMaterial color="#efb96a" wireframe /></mesh>
      <TextSprite text={`Unavailable: ${this.props.name}`} position={[0, 0.8, 0]} height={0.18} />
    </group> : this.props.children;
  }
}
