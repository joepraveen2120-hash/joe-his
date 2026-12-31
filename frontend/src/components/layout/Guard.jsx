// When something in a page breaks, only this page is missing: the menu and all other pages still work.
import { Component } from 'react';
import { RotateCw } from 'lucide-react';
import { Button, Card, Empty } from '../module/ui';

/** at: the address. Another one is a new try. */
export default class Guard extends Component {
  state = { broken: false };

  static getDerivedStateFromError() { return { broken: true }; }

  componentDidUpdate(before) { if (this.state.broken && before.at !== this.props.at) this.setState({ broken: false }); }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="page-body">
        <Card><Empty action={<Button icon={RotateCw} onClick={() => window.location.reload()}>Load the page again</Button>}>Something went wrong, and this page cannot be shown. What was saved is not lost. If it happens again, please tell your administrator which page it was.</Empty></Card>
      </div>
    );
  }
}
