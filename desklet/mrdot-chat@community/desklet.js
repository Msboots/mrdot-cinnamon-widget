const Desklet = imports.ui.desklet;
const St = imports.gi.St;
const Gio = imports.gi.Gio;
const GLib = imports.gi.GLib;
const ByteArray = imports.byteArray;
const Util = imports.misc.util;

class MrDotDesklet extends Desklet.Desklet {
    constructor(metadata, id) {
        super(metadata, id);
        this.setHeader('MrDot');
        this.box = new St.BoxLayout({vertical:true, style_class:'mrdot-chat-tile'});
        this._frameIndex = 0;
        this._look = Array.from({length:16}, (_,i) => Gio.icon_new_for_string(metadata.path + '/look/' + i + '.png'));
        this._lastPointer = null;
        this._lastMove = 0;
        this._tickCount = 0;
        this._shown = '';
        this._statusTick = 0;
        this._frames = Array.from({length:6}, (_,i) => Gio.icon_new_for_string(metadata.path + '/idle/' + i + '.png'));
        this.avatar = new St.Icon({gicon: this._frames[0], icon_size: 88, style_class:'mrdot-chat-avatar'});
        this.box.add_child(this.avatar);
        this.box.add_child(new St.Label({text:'MrDot', style_class:'mrdot-chat-name'}));
        this.status = new St.Label({text:'○ Статус неизвестен', style_class:'mrdot-chat-caption'});
        this.box.add_child(this.status);
        this.setContent(this.box);
        this._menu.addAction('Закрепить поверх окон', () => {
            Util.spawn([GLib.get_home_dir() + '/.local/bin/mrdot-widget-float']);
        });
        this._animationSource = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 90, () => {
            let pinned = false;
            try {
                let [ok, data] = GLib.file_get_contents(GLib.get_home_dir() + '/.cache/mrdot-widget-release-floating.pid');
                let pid = ByteArray.toString(data).trim();
                pinned = ok && /^[0-9]+$/.test(pid) && GLib.file_test('/proc/' + pid, GLib.FileTest.IS_DIR);
            } catch (_) {}
            this.actor.visible = !pinned;
            if (pinned) return GLib.SOURCE_CONTINUE;
            if (this._statusTick++ % 10 === 0) this._updateStatus();
            const [mx, my] = global.get_pointer();
            const now = GLib.get_monotonic_time();
            if (!this._lastPointer || mx !== this._lastPointer[0] || my !== this._lastPointer[1]) {
                this._lastMove = now;
                this._lastPointer = [mx, my];
            }
            const [ax, ay] = this.avatar.get_transformed_position();
            const [aw, ah] = this.avatar.get_transformed_size();
            const dx = mx - ax - aw / 2, dy = my - ay - ah / 2;
            let frame, id;
            if (Math.hypot(dx, dy) > 10 && now - this._lastMove < 1700000) {
                const direction = ((Math.round(Math.atan2(dx, -dy) * 8 / Math.PI) % 16) + 16) % 16;
                frame = this._look[direction]; id = 'look' + direction;
            } else {
                if ((++this._tickCount % 2) === 0) this._frameIndex = (this._frameIndex + 1) % this._frames.length;
                frame = this._frames[this._frameIndex]; id = 'idle' + this._frameIndex;
            }
            if (id !== this._shown) {
                this.avatar.gicon = frame;
                this._shown = id;
            }
            return GLib.SOURCE_CONTINUE;
        });
        this.connect('destroy', () => this._stopAnimation());
    }
    _updateStatus() {
        let label = '○ Статус неизвестен';
        try {
            let [ok, data] = GLib.file_get_contents(GLib.get_home_dir() + '/.cache/mrdot-widget-release-status.json');
            let v = JSON.parse(ByteArray.toString(data));
            let age = Date.now()/1000-v.updated;
            if (ok && v.scope === 'mint' && age >= 0 && age <= 180) {
               label = ({working:'◉ Работаю на Mint',ready:'✓ Готово на Mint',waiting:'◷ Жду на Mint'})[v.state] || label;
            }
        } catch (_) {}
        if (this.status.text !== label) this.status.text = label;
    }
    _stopAnimation() {
        if (this._animationSource) {
            GLib.source_remove(this._animationSource);
            this._animationSource = 0;
        }
    }
    on_desklet_removed() { this._stopAnimation(); }
    on_desklet_clicked() {
        Util.spawn([GLib.get_home_dir() + '/.local/bin/mrdot-widget-open']);
    }
}
function main(metadata, id) { return new MrDotDesklet(metadata, id); }
