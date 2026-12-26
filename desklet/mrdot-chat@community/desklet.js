const Desklet = imports.ui.desklet;
const St = imports.gi.St;
const Gio = imports.gi.Gio;
const GLib = imports.gi.GLib;
const ByteArray = imports.byteArray;
const Util = imports.misc.util;
const Tooltips = imports.ui.tooltips;
const Tweener = imports.ui.tweener;
const PIXEL_STATES = ["working", "ready", "waiting", "unknown", "thinking", "listening", "speaking", "error", "online", "offline", "terminal"];
const PIXEL_LABELS = {"working": "Работаю", "ready": "Готово", "waiting": "Жду", "unknown": "—", "thinking": "Думаю", "listening": "Слушаю", "speaking": "Говорю", "error": "Ошибка", "online": "На связи", "offline": "Офлайн", "terminal": "Команды"};
const PIXEL_TIPS = {"working": "Работаю на Mint", "ready": "Готово на Mint", "waiting": "Жду на Mint", "thinking": "Думаю на Mint", "listening": "Слушаю на Mint", "speaking": "Говорю на Mint", "error": "Ошибка на Mint", "online": "На связи на Mint", "offline": "Офлайн на Mint", "terminal": "Команды на Mint", "unknown": "Нет свежего сигнала о работе на Mint"};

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
        this.nameLabel = new St.Label({text:'●', style_class:'mrdot-mic-dot',reactive:true});
        this.micDotTip=new Tooltips.Tooltip(this.nameLabel,'Микрофон: нет звонка');
        this._icons = {};
        for(const key of [...PIXEL_STATES,'phone','phone-off','settings'])
            this._icons[key]=Gio.icon_new_for_string(metadata.path+'/controls/pixel-v1/16/'+key+'.png');
        for(const key of ['mic-on','mic-off','mic-idle','chat','pin-on','pin-off'])
            this._icons[key]=Gio.icon_new_for_string(metadata.path+'/controls/pixel-v1/24/'+key+'.png');
        this.controls=new St.BoxLayout({vertical:false,style_class:'mrdot-controls'});
        this.status=new St.Icon({gicon:this._icons.unknown,icon_size:16,reactive:true});
        this.workText=new St.Label({text:'—',style_class:'mrdot-work-text'});
        this.workPill=new St.BoxLayout({vertical:false,style_class:'mrdot-work-pill mrdot-work-unknown',reactive:true});
        this.workPill.add_child(this.status);this.workPill.add_child(this.workText);
        this.statusTip=new Tooltips.Tooltip(this.workPill,'Нет свежего сигнала о работе на Mint');
        this.details=new St.BoxLayout({vertical:false,style_class:'mrdot-detail-row'});
        this.details.add_child(this.workPill);
        this.callTime=new St.Label({text:'—',style_class:'mrdot-widget-call-time'});
        this.callIcon=new St.Icon({gicon:this._icons['phone-off'],icon_size:16,reactive:true});
        this.callTip=new Tooltips.Tooltip(this.callIcon,'Нет активного звонка');
        this.details.add_child(this.callIcon);
        this.details.add_child(this.callTime);
        this.details.add_child(this.nameLabel);
        this.chatButton=new St.Button({child:new St.Icon({gicon:this._icons.chat,icon_size:24}),style_class:'mrdot-fly-button',reactive:true,can_focus:false});
        this.chatTip=new Tooltips.Tooltip(this.chatButton,'Открыть чат');
        this.chatButton.connect('clicked',()=>Util.spawn([GLib.get_home_dir()+'/.local/bin/mrdot-widget-open']));
        this.controls.add_child(this.chatButton);
        this.micIcon=new St.Icon({gicon:this._icons['mic-idle'],icon_size:24});
        this.mic=new St.Button({child:this.micIcon,style_class:'mrdot-mic-button mrdot-fly-button',reactive:false,can_focus:false});
        this.micTip=new Tooltips.Tooltip(this.mic,'Нет активного микрофона');
        this.controls.add_child(this.mic);
        this.pin = new St.Button({child:new St.Icon({gicon:this._icons['pin-off'],icon_size:24}),style_class:'mrdot-pin-button mrdot-fly-button',reactive:true,can_focus:false});
        this.pinTip=new Tooltips.Tooltip(this.pin,'Закрепить поверх окон');
        this.pin.connect('clicked',()=>Util.spawn([GLib.get_home_dir()+'/.local/bin/mrdot-widget-float']));
        this.controls.add_child(this.pin);
        this.box.add_child(this.details);
        this.flyoutSlot=new St.Bin({height:42,child:this.controls});
        this.box.insert_child_at_index(this.flyoutSlot,0);
        this._menuOpen=false;this._micMuted=false;this.controls.hide();
        this.mic.connect('clicked', () => Util.spawn([GLib.get_home_dir()+'/.local/bin/mrdot-widget-call','toggle']));
        this.setContent(this.box);
        const settingsItem=this._menu.addAction('Настройки виджета…',()=>Util.spawn([GLib.get_home_dir()+'/.local/bin/mrdot-widget-preferences']));
        settingsItem.addActor(new St.Icon({gicon:this._icons.settings,icon_size:16}),{span:0});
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
            if (this._statusTick++ % 6 === 0) { this._updateStatus(); this._updateCall(); }
            const pulse=this._workIcon==='working' && Math.floor(GLib.get_monotonic_time()/500000)%2===0;
            if(this._pulse!==pulse){this._pulse=pulse;this.workPill.set_style_class_name('mrdot-work-pill mrdot-work-'+(this._workIcon||'unknown')+(pulse?' mrdot-work-pulse':''));}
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
        let label = 'Нет свежего сигнала о работе на Mint', key='unknown';
        try {
            let [ok, data] = GLib.file_get_contents(GLib.get_home_dir() + '/.cache/mrdot-widget-release-status.json');
            let v = JSON.parse(ByteArray.toString(data));
            let age = Date.now()/1000-v.updated;
            if (ok && v.scope === 'mint' && age >= 0 && age <= 180) {
               if(PIXEL_STATES.includes(v.state)){key=v.state;label=PIXEL_TIPS[key];}
            }
        } catch (_) {}
        if(this._workIcon!==key) {this.status.gicon=this._icons[key];this.workText.text=PIXEL_LABELS[key];this.statusTip.set_text(label);this._workIcon=key;this.workPill.set_style_class_name('mrdot-work-pill mrdot-work-'+key);}
    }
    _updateCall() {
        let stamp='—', mic='Нет активного микрофона', active=false, muted=false;
        try {
            let [ok,data]=GLib.file_get_contents(GLib.get_home_dir()+'/.cache/mrdot-widget-release-call.json');
            let v=JSON.parse(ByteArray.toString(data)), now=Date.now()/1000;
            if(ok && now-v.updated<4 && now>=v.updated) {
                if(v.state==='active') {
                    const t=Math.max(0,Math.floor(now-v.started));
                    const pad=n=>String(n).padStart(2,'0');
                    stamp=(t>=3600?pad(Math.floor(t/3600))+':':'')+pad(Math.floor(t/60)%60)+':'+pad(t%60);
                    active=true; muted=v.muted;
                    mic=muted?'Микрофон: выкл.':'Микрофон: вкл.';
                } else if(v.state==='idle') stamp='—';
            }
        } catch (_) {}
        this.callTime.text=stamp;this.callTime.visible=active;
        if(this._callActive!==active){this._callActive=active;this.callIcon.gicon=this._icons[active?'phone':'phone-off'];this.callTip.set_text(active?'Активный звонок':'Нет активного звонка');}
        const key=active?(muted?'mic-off':'mic-on'):'mic-idle';
        if(this._micKey!==key) {this.micIcon.gicon=this._icons[key];this.micTip.set_text(mic);this._micKey=key;}
        this.mic.reactive=active;
        const stillMuted=active&&muted;
        if(this._micMuted!==stillMuted){this._micMuted=stillMuted;if(!this._menuOpen)this._syncCollapsedMic();}
        this.mic.set_style_class_name('mrdot-mic-button mrdot-fly-button'+(muted?' mrdot-mic-muted':''));
        let prefs={show_mic_dot:true,mic_on_color:'#70e4a4',mic_off_color:'#fa8585'};
        try {let [ok,data]=GLib.file_get_contents(GLib.get_home_dir()+'/.config/mrdot-widget-release/preferences.json');let v=JSON.parse(ByteArray.toString(data));if(ok){if(typeof v.show_mic_dot==='boolean')prefs.show_mic_dot=v.show_mic_dot;for(const k of ['mic_on_color','mic_off_color'])if(typeof v[k]==='string'&&/^#[0-9a-fA-F]{6}$/.test(v[k]))prefs[k]=v[k];}}catch(_){}
        this.nameLabel.visible=prefs.show_mic_dot;
        const color=active?(muted?prefs.mic_off_color:prefs.mic_on_color):'#78848b';
        if(this._dotColor!==color){this.nameLabel.set_style('color: '+color+';');this._dotColor=color;}
        const badge=active?'●':'○';
        const state=active?(muted?'muted':'live'):'idle';
        if(this._badgeState!==state) {
            this.nameLabel.text=badge;
            this.nameLabel.set_style_class_name('mrdot-mic-dot mrdot-dot-'+state);
            this.micDotTip.set_text(mic+(active?' (F1)':''));
            this.box.set_style_class_name('mrdot-chat-tile mrdot-tile-'+state);
            this._badgeState=state;
        }
    }
    _stopAnimation() {
        if (this._animationSource) {
            GLib.source_remove(this._animationSource);
            this._animationSource = 0;
        }
    }
    on_desklet_removed() { this._stopAnimation(); }
    _syncCollapsedMic() {
        if(this._menuOpen)return;
        this.chatButton.hide();this.pin.hide();
        if(this._micMuted){Tweener.removeTweens(this.mic);this.mic.opacity=255;this.mic.translation_y=0;this.mic.show();this.controls.show();}
        else {this.controls.hide();this.mic.hide();}
    }
    on_desklet_clicked() {
        this._menuOpen=!this._menuOpen;
        const buttons=[this.chatButton,this.mic,this.pin];
        for(const item of buttons) Tweener.removeTweens(item);
        if(!this._menuOpen) {this._syncCollapsedMic();return;}
        this.controls.show();
        buttons.forEach((item,i)=>{item.show();if(item===this.mic&&this._micMuted){item.opacity=255;item.translation_y=0;return;}item.opacity=0;item.translation_y=12;Tweener.addTween(item,{opacity:255,translation_y:0,time:0.19,delay:i*0.065,transition:'easeOutBack'});});
    }
}
function main(metadata, id) { return new MrDotDesklet(metadata, id); }
