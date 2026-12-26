const Desklet = imports.ui.desklet;
const St = imports.gi.St;
const Clutter = imports.gi.Clutter;
const Main = imports.ui.main;
const Gio = imports.gi.Gio;
const GLib = imports.gi.GLib;
const ByteArray = imports.byteArray;
const Util = imports.misc.util;
const Tooltips = imports.ui.tooltips;
const Tweener = imports.ui.tweener;
const PIXEL_STATES = ["working", "ready", "waiting", "unknown", "thinking", "listening", "speaking", "error", "online", "offline", "terminal", "browser", "idle"];
const PIXEL_LABELS = {"working": "Работаю", "ready": "Готово", "waiting": "Жду", "unknown": "Нет данных", "thinking": "Думаю", "listening": "Слушаю", "speaking": "Говорю", "error": "Ошибка", "online": "На связи", "offline": "Офлайн", "terminal": "Команды", "browser":"Браузер", "idle":"Ожидание"};
const PIXEL_TIPS = {"working": "Работаю на Mint", "ready": "Готово на Mint", "waiting": "Жду на Mint", "thinking": "Думаю на Mint", "listening": "Слушаю на Mint", "speaking": "Говорю на Mint", "error": "Ошибка на Mint", "online": "На связи на Mint", "offline": "Офлайн на Mint", "terminal": "Команды на Mint", "browser":"Браузер на Mint", "idle":"Ожидание на Mint", "unknown": "Нет данных о работе на Mint. Нет свежего явного сигнала Dot."};

function workStatus(v, now, call=null, dot=null) {
    const validDot=dot && dot.scope==='dot' && PIXEL_STATES.includes(dot.state) &&
        dot.state!=='unknown' && Number.isFinite(dot.updated) && dot.updated<=now &&
        Number.isFinite(dot.ttl) && dot.ttl>0 && dot.ttl<=180;
    if(validDot && now-dot.updated<=dot.ttl)
        return {key:dot.state, label:'Dot: '+PIXEL_LABELS[dot.state]+' (явный сигнал задачи)'};
    const dotNote=validDot?' Последний сигнал Dot: '+PIXEL_LABELS[dot.state]+' · '+Math.floor((now-dot.updated)/60)+' мин назад (устарел).':'';
    const local=localWorkStatus(v,now,call);
    return {...local,label:local.label+dotNote};
}
function localWorkStatus(v, now, call=null) {
    let fallback = {key:'unknown', label:PIXEL_TIPS.unknown};
    if (call && Number.isFinite(call.updated) && call.updated<=now && now-call.updated<4 &&
        ['active','idle','unknown','ambiguous'].includes(call.state)) {
        const active=call.state==='active';
        fallback={key:'online', text:active?'Звонок':'Mint', label:
            (active?'Активный звонок на Mint.':call.state==='idle'?'Монитор Mint отвечает, звонка нет.':'Монитор Mint отвечает, состояние звонка не определено.')+
            ' Нет свежего локального рабочего статуса. Нет свежего явного сигнала Dot.'};
    }
    if (!v || v.scope !== 'mint' || !PIXEL_STATES.includes(v.state) ||
        !Number.isFinite(v.updated) || v.updated > now) return fallback;
    const age = now-v.updated;
    if (v.state === 'unknown') return fallback;
    if (age <= 180) return {key:v.state, label:PIXEL_TIPS[v.state]};
    return {...fallback, label:fallback.label+' Последний статус на Mint: '+PIXEL_LABELS[v.state]+
        ' · '+Math.floor(age/60)+' мин назад (устарел).'};
}

class MrDotDesklet extends Desklet.Desklet {
    constructor(metadata, id) {
        super(metadata, id);
        this.setHeader('MrDot');
        this.box = new St.BoxLayout({vertical:true, style_class:'mrdot-chat-tile'});
        this.box.set_style('background-color:transparent;border-width:0px;border-color:transparent;box-shadow:none;padding:2px;spacing:2px;');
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
        this.workText=new St.Label({text:'Нет данных',style_class:'mrdot-work-text'});
        this.workPill=new St.BoxLayout({vertical:false,style_class:'mrdot-work-pill mrdot-work-unknown',reactive:true});
        this.workPill.add_child(this.status);this.workPill.add_child(this.workText);
        this.statusTip=new Tooltips.Tooltip(this.workPill,'Нет данных о работе на Mint. Нет свежего явного сигнала Dot.');
        this.details=new St.BoxLayout({vertical:false,style_class:'mrdot-detail-row'});
        // A matching invisible dot keeps the actual status centered, not just the row.
        this.balanceLabel=new St.Label({text:this.nameLabel.text,style_class:'mrdot-mic-dot',opacity:0,reactive:false});
        this.details.add_child(this.balanceLabel);
        this.details.add_child(this.workPill);
        this.callTime=new St.Label({text:'—',style_class:'mrdot-call-time'});
        this.callIcon=new St.Icon({gicon:this._icons['phone-off'],icon_size:16,reactive:true});
        this.callTip=new Tooltips.Tooltip(this.callIcon,'Нет активного звонка');
        this.callRow=new St.BoxLayout({vertical:false,style_class:'mrdot-detail-row'});
        this.callRow.add_child(this.callIcon);
        this.callRow.add_child(this.callTime);
        this.callSlot=new St.Bin({x_align:St.Align.MIDDLE,child:this.callRow});
        this.box.insert_child_at_index(this.callSlot,0);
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
        this.pin.connect('clicked',()=>this._pinCurrentPosition());
        this.controls.add_child(this.pin);
        this.detailSlot=new St.Bin({x_align:St.Align.MIDDLE,child:this.details});
        this.box.add_child(this.detailSlot);
        this.flyoutSlot=new St.Bin({height:42,x_align:St.Align.MIDDLE,child:this.controls});
        this.box.insert_child_at_index(this.flyoutSlot,0);
        this._menuOpen=false;this._micMuted=false;this.controls.hide();
        this.mic.connect('clicked', () => Util.spawn([GLib.get_home_dir()+'/.local/bin/mrdot-widget-call','toggle']));
        this.setContent(this.box);
        const settingsItem=this._menu.addAction('Настройки виджета…',()=>Util.spawn([GLib.get_home_dir()+'/.local/bin/mrdot-widget-preferences']));
        settingsItem.addActor(new St.Icon({gicon:this._icons.settings,icon_size:16}),{span:0});
        this._menu.addAction('Закрепить поверх окон', () => {
            this._pinCurrentPosition();
        });
        this._installSafeDrag();
        this._animationSource = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 90, () => {
            this._safeDragTick();
            let pinned = false;
            try {
                let [ok, data] = GLib.file_get_contents(GLib.get_home_dir() + '/.cache/mrdot-widget-release-floating.pid');
                let pid = ByteArray.toString(data).trim();
                if(ok&&/^[0-9]+$/.test(pid)){
                    let [valid,cmd]=GLib.file_get_contents('/proc/'+pid+'/cmdline');
                    const argv=[];let start=0;
                    if(valid)for(let i=0;i<=cmd.length;i++)if(i===cmd.length||cmd[i]===0){argv.push(ByteArray.toString(cmd.slice(start,i)));start=i+1;}
                    pinned=valid&&argv.includes(GLib.get_home_dir()+'/.local/bin/mrdot-widget-float');
                }
            } catch (_) {}
            this.actor.visible = !pinned;
            if(pinned){this._pinPending=0;this._wasPinned=true;return GLib.SOURCE_CONTINUE;}
            // The floating window writes its current avatar center before removing its PID marker.
            if(this._wasPinned){this._wasPinned=false;this._resumeFloating=true;}
            if(this._resumeFloating){this._resumeFloating=false;this._restoreFloatingPosition();}
            else if(!this._positionChecked){this._positionChecked=true;this._restoreFloatingPosition();}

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
        let v=null, call=null, dot=null;
        try {
            let [ok, data] = GLib.file_get_contents(GLib.get_home_dir() + '/.cache/mrdot-widget-release-status.json');
            if(ok)v=JSON.parse(ByteArray.toString(data));
        } catch (_) {}
        try {
            let [ok,data]=GLib.file_get_contents(GLib.get_home_dir()+'/.cache/mrdot-widget-release-call.json');
            if(ok)call=JSON.parse(ByteArray.toString(data));
        } catch (_) {}
        try {
            let [ok,data]=GLib.file_get_contents(GLib.get_home_dir()+'/.cache/mrdot-widget-release-dot-status.json');
            if(ok)dot=JSON.parse(ByteArray.toString(data));
        } catch (_) {}
        const {key,label,text}=workStatus(v,Date.now()/1000,call,dot);
        const display=text||PIXEL_LABELS[key];
        if(this.workText.text!==display)this.workText.text=display;
        if(this._statusLabel!==label){this.statusTip.set_text(label);this._statusLabel=label;}
        if(this._workIcon!==key) {this.status.gicon=this._icons[key];this._workIcon=key;this.workPill.set_style_class_name('mrdot-work-pill mrdot-work-'+key);}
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
        this.nameLabel.visible=prefs.show_mic_dot;this.balanceLabel.visible=prefs.show_mic_dot;
        const color=active?(muted?prefs.mic_off_color:prefs.mic_on_color):'#78848b';
        if(this._dotColor!==color){this.nameLabel.set_style('color: '+color+';');this._dotColor=color;}
        const badge=active?'●':'○';
        const state=active?(muted?'muted':'live'):'idle';
        if(this._badgeState!==state) {
            this.nameLabel.text=badge;this.balanceLabel.text=badge;
            this.nameLabel.set_style_class_name('mrdot-mic-dot mrdot-dot-'+state);
            this.micDotTip.set_text(mic+(active?' (F1)':''));
            this.box.set_style_class_name('mrdot-chat-tile mrdot-tile-'+state);
            this._badgeState=state;
        }
    }
    // Never grab the pointer: ordinary click and drag are separate, and a drag
    // is just a move of this desklet on the Cinnamon desktop.
    _installSafeDrag() {
        const d=this._draggable;
        if(d.buttonPressEventId){this.actor.disconnect(d.buttonPressEventId);d.buttonPressEventId=0;}
        this._dragPressId=this.actor.connect('button-press-event',(_a,e)=>{
            const src=e.get_source();
            if(e.get_button()!==1||d.inhibit||(e.get_click_count&&e.get_click_count()>1)||
               (src&&(src===this.controls||this.controls.contains(src)))){
                this._cancelSafeDrag();return Clutter.EVENT_PROPAGATE;
            }
            const [x,y]=e.get_coords(), [ox,oy]=this.actor.get_position();
            this._dragPending={x,y,ox,oy,moved:false};this._suppressRelease=false;
            return Clutter.EVENT_PROPAGATE;
        });
        this._dragStageId=global.stage.connect('captured-event',(_a,e)=>{
            const t=e.type();
            if(t===Clutter.EventType.BUTTON_RELEASE&&e.get_button()===1){
                const p=this._dragPending;
                this._dragPending=null;
                if(p&&p.moved){this._persistSafePosition();this._restoreDragFocus(p);return Clutter.EVENT_STOP;}
                if(this._suppressRelease){this._suppressRelease=false;return Clutter.EVENT_STOP;}
                return Clutter.EVENT_PROPAGATE;
            }
            if(t===Clutter.EventType.KEY_PRESS&&e.get_key_symbol()===Clutter.KEY_Escape&&this._dragPending){
                this._cancelSafeDrag();return Clutter.EVENT_STOP;
            }
            if(t!==Clutter.EventType.MOTION||!this._dragPending)return Clutter.EVENT_PROPAGATE;
            const p=this._dragPending;
            if(d.inhibit||!(e.get_state()&Clutter.ModifierType.BUTTON1_MASK)){
                this._cancelSafeDrag();return Clutter.EVENT_PROPAGATE;
            }
            const [x,y]=e.get_coords();
            if(!p.moved&&Math.hypot(x-p.x,y-p.y)<9)return Clutter.EVENT_PROPAGATE;
            if(!p.moved){
                p.oldFocus=global.stage.get_key_focus();
                this.actor.can_focus=true;
                global.stage.set_key_focus(this.actor);
                p.moved=true;
                this._dragEscapeName=this.metadata.uuid+'-drag-escape-'+this.instance_id;
                Main.keybindingManager.addHotKey(this._dragEscapeName,'Escape',()=>this._cancelSafeDrag());
            }
            this.actor.set_position(Math.round(p.ox+x-p.x),Math.round(p.oy+y-p.y));
            return Clutter.EVENT_STOP;
        });
        this._dragFocusId=global.stage.connect('notify::key-focus',()=>{if(this._dragPending&&this._dragPending.moved)this._cancelSafeDrag();});
    }
    _avatarCenter() {
        const [x,y]=this.avatar.get_transformed_position(),[w,h]=this.avatar.get_transformed_size();
        return [x+w/2,y+h/2];
    }
    _pinCurrentPosition() {
        const now=GLib.get_monotonic_time();
        if(this._pinPending&&now-this._pinPending<2000000)return;
        this._pinPending=now;
        const [x,y]=this._avatarCenter();
        Util.spawn([GLib.get_home_dir()+'/.local/bin/mrdot-widget-float','--anchor',String(Math.round(x)),String(Math.round(y))]);
    }
    _restoreFloatingPosition() {
        const path=GLib.get_home_dir()+'/.cache/mrdot-widget-release-floating-position.json';
        try{
            const [ok,data]=GLib.file_get_contents(path);
            if(!ok)return;
            const p=JSON.parse(ByteArray.toString(data));
            if(p.version!==1||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.updated)||
               p.updated>Date.now()/1000+5||Date.now()/1000-p.updated>120)return;
            const [cx,cy]=this._avatarCenter(),[ox,oy]=this.actor.get_position();
            this.actor.set_position(Math.round(ox+p.x-cx),Math.round(oy+p.y-cy));
            this._persistSafePosition(false);
            Gio.File.new_for_path(path).delete(null);
        }catch(e){}
    }
    _persistSafePosition(snap=true) {
        let [x,y]=this.actor.get_position();
        if(snap&&global.settings.get_boolean('desklet-snap')){
            const step=Math.max(1,global.settings.get_int('desklet-snap-interval'));
            x=Math.round(x/step)*step;y=Math.round(y/step)*step;
        }
        this.actor.set_position(x,y);
        const entries=global.settings.get_strv('enabled-desklets');
        const prefix=this.metadata.uuid+':'+this.instance_id+':';
        const index=entries.findIndex(entry=>entry.startsWith(prefix));
        if(index<0)return;
        entries[index]=prefix+x+':'+y;
        // Keep Cinnamon's live definition in sync before changing only our entry.
        const def=imports.ui.deskletManager.definitions.find(v=>v.uuid===this.metadata.uuid&&String(v.desklet_id)===String(this.instance_id));
        if(def){def.x=String(x);def.y=String(y);}
        global.settings.set_strv('enabled-desklets',entries);
    }
    _restoreDragFocus(p) {
        if(this._dragEscapeName){Main.keybindingManager.removeHotKey(this._dragEscapeName);this._dragEscapeName=null;}
        if(global.stage.get_key_focus()===this.actor)global.stage.set_key_focus(p.oldFocus||null);
    }
    _cancelSafeDrag() {
        const p=this._dragPending;
        this._dragPending=null;
        if(p&&p.moved){
            this.actor.set_position(p.ox,p.oy);this._suppressRelease=true;this._restoreDragFocus(p);
        }
    }
    _safeDragTick() {
        if(!(global.get_pointer()[2]&Clutter.ModifierType.BUTTON1_MASK)){
            this._cancelSafeDrag();this._suppressRelease=false;
        }
    }
    _stopSafeDrag() {
        this._cancelSafeDrag();
        for(const id of [this._dragStageId,this._dragFocusId])if(id)global.stage.disconnect(id);
        this._dragStageId=0;this._dragFocusId=0;
        if(this._dragEscapeName){Main.keybindingManager.removeHotKey(this._dragEscapeName);this._dragEscapeName=null;}
    }
    _stopAnimation() {
        this._stopSafeDrag();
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
    on_desklet_clicked(event) {
        const src=event&&event.get_source();
        if(event&&event.get_button()!==1)return;
        if(src&&(this.controls.contains(src)||src===this.controls))return;
        this._menuOpen=!this._menuOpen;
        const buttons=[this.chatButton,this.mic,this.pin];
        for(const item of buttons) Tweener.removeTweens(item);
        if(!this._menuOpen) {this._syncCollapsedMic();return;}
        this.controls.show();
        buttons.forEach((item,i)=>{item.show();if(item===this.mic&&this._micMuted){item.opacity=255;item.translation_y=0;return;}item.opacity=0;item.translation_y=12;Tweener.addTween(item,{opacity:255,translation_y:0,time:0.19,delay:i*0.065,transition:'easeOutBack'});});
    }
}
function main(metadata, id) { return new MrDotDesklet(metadata, id); }
