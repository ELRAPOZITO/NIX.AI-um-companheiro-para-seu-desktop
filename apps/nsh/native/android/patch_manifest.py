"""Change two application attributes in Android binary XML, preserving the rest.

No decompile/re-link: resource IDs, icons, permissions, components and unknown
chunks remain intact. All string/attribute indices retain their meaning.
"""
import struct

NO_INDEX = 0xFFFFFFFF
ANDROID = "http://schemas.android.com/apk/res/android"
NAME_ID = 0x01010003
BACKUP_ID = 0x01010280
SCREEN_ORIENTATION_ID = 0x0101001E
TTS_ACTION = "android.intent.action.TTS_SERVICE"
GMS_PACKAGE = "com.google.android.gms"


def u16(data, offset):
    return struct.unpack_from("<H", data, offset)[0]


def u32(data, offset):
    return struct.unpack_from("<I", data, offset)[0]


def length(data, offset, utf8):
    if utf8:
        first = data[offset]
        return (((first & 0x7F) << 8) | data[offset + 1], offset + 2) if first & 0x80 else (first, offset + 1)
    first = u16(data, offset)
    return (((first & 0x7FFF) << 16) | u16(data, offset + 2), offset + 4) if first & 0x8000 else (first, offset + 2)


def parse_strings(pool):
    header, count, flags, start = u16(pool, 2), u32(pool, 8), u32(pool, 16), u32(pool, 20)
    utf8 = bool(flags & 0x100)
    strings = []
    for index in range(count):
        offset = start + u32(pool, header + index * 4)
        size, offset = length(pool, offset, utf8)
        if utf8:
            size, offset = length(pool, offset, True)
        strings.append(pool[offset:offset + size * (1 if utf8 else 2)].decode("utf-8" if utf8 else "utf-16-le"))
    return strings


def extend_pool(pool, strings, values):
    additions = list(dict.fromkeys(value for value in values if value not in strings))
    if not additions:
        return pool
    header, count, styles = u16(pool, 2), u32(pool, 8), u32(pool, 12)
    start, style_start = u32(pool, 20), u32(pool, 24)
    utf8 = bool(u32(pool, 16) & 0x100)
    string_data = bytearray(pool[start:style_start or len(pool)])
    offsets = []
    for value in additions:
        offsets.append(len(string_data))
        encoded = value.encode("utf-8" if utf8 else "utf-16-le")
        units = len(value.encode("utf-16-le")) // 2
        if units >= 128 or (utf8 and len(encoded) >= 128):
            raise ValueError("Plugin string too long")
        string_data.extend(bytes([units, len(encoded)]) + encoded + b"\0" if utf8 else struct.pack("<H", units) + encoded + b"\0\0")
        strings.append(value)
    string_data.extend(b"\0" * (-len(string_data) % 4))
    prefix = bytearray(pool[:header])
    struct.pack_into("<I", prefix, 8, len(strings))
    new_start = start + 4 * len(additions)
    struct.pack_into("<I", prefix, 20, new_start)
    struct.pack_into("<I", prefix, 24, new_start + len(string_data) if style_start else 0)
    old_offsets = pool[header:header + count * 4]
    style_offsets_and_gap = pool[header + count * 4:start]
    result = prefix + old_offsets + struct.pack("<" + "I" * len(offsets), *offsets) + style_offsets_and_gap + string_data + (pool[style_start:] if style_start else b"")
    struct.pack_into("<I", result, 4, len(result))
    return bytes(result)


def element_tags(name, attributes=b""):
    start = struct.pack("<HHIII", 0x102, 16, 36 + len(attributes), 0, NO_INDEX)
    start += struct.pack("<IIHHHHHH", NO_INDEX, name, 20, 20, len(attributes) // 20, 0, 0, 0) + attributes
    end = struct.pack("<HHIII", 0x103, 16, 24, 0, NO_INDEX) + struct.pack("<II", NO_INDEX, name)
    return start, end


def patch(data, application, allow_backup=False, orientation="landscape", permissions=(), activity_name=None):
    if len(data) < 8 or u16(data, 0) != 3 or u16(data, 2) != 8 or u32(data, 4) != len(data):
        raise ValueError("Invalid Android binary manifest")
    chunks = []
    offset = 8
    while offset < len(data):
        size = u32(data, offset + 4)
        if size < 8 or offset + size > len(data):
            raise ValueError("Invalid Android XML chunk")
        chunks.append(data[offset:offset + size])
        offset += size
    pool_index = next(i for i, chunk in enumerate(chunks) if u16(chunk, 0) == 1)
    strings = parse_strings(chunks[pool_index])
    permissions = tuple(dict.fromkeys(permissions))
    supported_permissions = (
        "android.permission.ACCESS_NETWORK_STATE",
        "android.permission.CAMERA",
        "android.permission.RECORD_AUDIO",
        "android.permission.MODIFY_AUDIO_SETTINGS",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.ACTIVITY_RECOGNITION",
        "android.permission.READ_CALENDAR",
        "android.permission.WRITE_CALENDAR",
        "android.permission.REQUEST_INSTALL_PACKAGES",
        "android.permission.BLUETOOTH",
        "android.permission.BLUETOOTH_ADMIN",
        "android.permission.BLUETOOTH_SCAN",
        "android.permission.BLUETOOTH_CONNECT",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_MICROPHONE",
        "com.android.alarm.permission.SET_ALARM",
        "android.permission.WAKE_LOCK",
        "android.permission.RECEIVE_BOOT_COMPLETED",
    )
    if any(value not in supported_permissions for value in permissions):
        raise ValueError("Unsupported app plugin permission")
    orientation_value = {"landscape": 0, "fullUser": 13}.get(orientation)
    if orientation_value is None:
        raise ValueError("Unsupported app orientation")
    reminder_receiver = "com.superlooi.nsh.NixReminderReceiver"
    notification_listener = "com.superlooi.nsh.NixNotificationListener"
    bind_listener_permission = "android.permission.BIND_NOTIFICATION_LISTENER_SERVICE"
    listener_action = "android.service.notification.NotificationListenerService"
    wake_service = "com.superlooi.nsh.NixWakeWordService"
    dream_service = "com.superlooi.nsh.NixDockDreamService"
    bind_dream_permission = "android.permission.BIND_DREAM_SERVICE"
    dream_action = "android.service.dreams.DreamService"
    voice_interaction_service = "com.superlooi.nsh.NixVoiceInteractionService"
    voice_session_service = "com.superlooi.nsh.NixVoiceInteractionSessionService"
    bind_voice_permission = "android.permission.BIND_VOICE_INTERACTION"
    voice_interaction_action = "android.service.voice.VoiceInteractionService"
    assist_action = "android.intent.action.ASSIST"
    default_category = "android.intent.category.DEFAULT"

    add_speech_query = orientation == "fullUser" and TTS_ACTION not in strings
    add_gms_query = orientation == "fullUser" and GMS_PACKAGE not in strings
    add_reminder_receiver = orientation == "fullUser" and reminder_receiver not in strings
    add_notification_listener = orientation == "fullUser" and notification_listener not in strings
    add_wake_service = orientation == "fullUser" and wake_service not in strings
    add_dream_service = orientation == "fullUser" and dream_service not in strings
    add_voice_interaction = orientation == "fullUser" and voice_interaction_service not in strings
    add_voice_session = orientation == "fullUser" and voice_session_service not in strings
    add_assist_filter = orientation == "fullUser" and assist_action not in strings
    extra_strings = []
    if add_speech_query:
        extra_strings.extend(["queries", "intent", "action", TTS_ACTION])
    if add_gms_query:
        extra_strings.extend(["queries", "package", GMS_PACKAGE])
    if add_reminder_receiver:
        extra_strings.extend(["receiver", "exported", reminder_receiver])
    if add_notification_listener:
        extra_strings.extend(["service", "exported", "permission", "intent-filter", "action", notification_listener, bind_listener_permission, listener_action])
    if add_wake_service:
        extra_strings.extend(["service", "exported", "foregroundServiceType", wake_service])
    if add_dream_service:
        extra_strings.extend(["service", "exported", "permission", "intent-filter", "action", "category", dream_service, bind_dream_permission, dream_action, default_category])
    if add_voice_interaction:
        extra_strings.extend(["service", "exported", "permission", "intent-filter", "action", voice_interaction_service, bind_voice_permission, voice_interaction_action])
    if add_voice_session:
        extra_strings.extend(["service", "exported", "permission", voice_session_service, bind_voice_permission])
    if add_assist_filter:
        extra_strings.extend(["intent-filter", "action", "category", assist_action, default_category])
    chunks[pool_index] = extend_pool(chunks[pool_index], strings, [ANDROID, "name", "allowBackup", "usesCleartextTraffic", "extractNativeLibs", "screenOrientation", application] + (["uses-permission", *permissions] if permissions else []) + extra_strings)
    resource_index = next(i for i, chunk in enumerate(chunks) if u16(chunk, 0) == 0x180)
    resources = list(struct.unpack("<" + "I" * ((len(chunks[resource_index]) - 8) // 4), chunks[resource_index][8:]))

    def resolve_attr_index(name, res_id):
        # Prefere índice já associado ao resource ID na tabela 0x180 (evita conflito com tags homônimas como <permission>)
        for idx, value in enumerate(strings):
            if value == name and idx < len(resources) and resources[idx] == res_id:
                return idx
        return strings.index(name)

    indices = {
        ANDROID: strings.index(ANDROID),
        application: strings.index(application),
        "name": resolve_attr_index("name", NAME_ID),
        "allowBackup": resolve_attr_index("allowBackup", BACKUP_ID),
        "usesCleartextTraffic": resolve_attr_index("usesCleartextTraffic", 0x010104ec),
        "extractNativeLibs": resolve_attr_index("extractNativeLibs", 0x010104ea),
        "screenOrientation": resolve_attr_index("screenOrientation", SCREEN_ORIENTATION_ID),
    }
    extra_attr_resources = []
    if add_reminder_receiver or add_notification_listener or add_wake_service or add_dream_service or add_voice_interaction or add_voice_session:
        indices["exported"] = resolve_attr_index("exported", 0x01010010)
        extra_attr_resources.append(("exported", 0x01010010))
    if add_notification_listener or add_dream_service or add_voice_interaction or add_voice_session:
        indices["permission"] = resolve_attr_index("permission", 0x01010006)
        extra_attr_resources.append(("permission", 0x01010006))
    if add_wake_service:
        # android.R.attr.foregroundServiceType = 0x01010599 (16844185, validado no SDK 35 android.jar)
        indices["foregroundServiceType"] = resolve_attr_index("foregroundServiceType", 0x01010599)
        extra_attr_resources.append(("foregroundServiceType", 0x01010599))
    max_attr_index = max([indices["name"], indices["allowBackup"], indices["usesCleartextTraffic"], indices["extractNativeLibs"], indices["screenOrientation"]] + [indices[n] for n, _ in extra_attr_resources])
    if max_attr_index + 1 > len(resources):
        resources.extend([0] * (max_attr_index + 1 - len(resources)))
    for name, resource in [("name", NAME_ID), ("allowBackup", BACKUP_ID), ("usesCleartextTraffic", 0x010104ec), ("extractNativeLibs", 0x010104ea), ("screenOrientation", SCREEN_ORIENTATION_ID), *extra_attr_resources]:
        index = indices[name]
        if resources[index] not in (0, resource):
            raise ValueError("Conflicting manifest resource ID")
        resources[index] = resource
    chunks[resource_index] = struct.pack("<HHI", 0x180, 8, 8 + len(resources) * 4) + struct.pack("<" + "I" * len(resources), *resources)
    found = False
    for index, chunk in enumerate(chunks):
        if u16(chunk, 0) != 0x102 or strings[u32(chunk, 20)] != "application":
            continue
        if found or u16(chunk, 2) != 16 or u16(chunk, 26) != 20:
            raise ValueError("Unsupported application element")
        found = True
        start, count = 16 + u16(chunk, 24), u16(chunk, 28)
        attrs = [chunk[start + i * 20:start + (i + 1) * 20] for i in range(count)]
        specials = [attrs[u16(chunk, position) - 1][:8] if u16(chunk, position) else None for position in (30, 32, 34)]
        replacement = {
            indices["name"]: struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], indices[application], 8, 0, 3, indices[application]),
            indices["allowBackup"]: struct.pack("<IIIHBBI", indices[ANDROID], indices["allowBackup"], NO_INDEX, 8, 0, 0x12, int(allow_backup)),
        }
        replacement[indices["usesCleartextTraffic"]] = struct.pack("<IIIHBBI", indices[ANDROID], indices["usesCleartextTraffic"], NO_INDEX, 8, 0, 0x12, 0)
        replacement[indices["extractNativeLibs"]] = struct.pack("<IIIHBBI", indices[ANDROID], indices["extractNativeLibs"], NO_INDEX, 8, 0, 0x12, 1)
        retained = []
        for attr in attrs:
            name = u32(attr, 4)
            if u32(attr, 0) == indices[ANDROID] and name in replacement:
                if name == indices["name"] and strings[u32(attr, 16)] != application:
                    raise ValueError("An existing custom Application cannot be replaced")
                continue
            retained.append(attr)
        attrs = retained + list(replacement.values())
        attrs.sort(key=lambda attr: resources[u32(attr, 4)] if u32(attr, 4) < len(resources) and resources[u32(attr, 4)] else NO_INDEX)
        prefix = bytearray(chunk[:start])
        struct.pack_into("<H", prefix, 28, len(attrs))
        for position, special in zip((30, 32, 34), specials):
            struct.pack_into("<H", prefix, position, next((i + 1 for i, attr in enumerate(attrs) if attr[:8] == special), 0))
        updated = prefix + b"".join(attrs) + chunk[start + count * 20:]
        struct.pack_into("<I", updated, 4, len(updated))
        chunks[index] = bytes(updated)
    if not found:
        raise ValueError("Manifest has no application")
    for index, chunk in enumerate(chunks):
        if u16(chunk, 0) != 0x102 or strings[u32(chunk, 20)] != "activity":
            continue
        start, count = 16 + u16(chunk, 24), u16(chunk, 28)
        attrs = [chunk[start + i * 20:start + (i + 1) * 20] for i in range(count)]
        if activity_name and not any(u32(attr, 0) == indices[ANDROID] and u32(attr, 4) == indices["name"]
                                     and attr[15] == 3 and strings[u32(attr, 16)] == activity_name for attr in attrs):
            continue
        attrs = [attr for attr in attrs if not (u32(attr, 0) == indices[ANDROID] and u32(attr, 4) == indices["screenOrientation"])]
        attrs.append(struct.pack("<IIIHBBI", indices[ANDROID], indices["screenOrientation"], NO_INDEX, 8, 0, 0x10, orientation_value))
        attrs.sort(key=lambda attr: resources[u32(attr, 4)] if u32(attr, 4) < len(resources) and resources[u32(attr, 4)] else NO_INDEX)
        updated = bytearray(chunk[:start])
        struct.pack_into("<H", updated, 28, len(attrs))
        updated.extend(b"".join(attrs) + chunk[start + count * 20:])
        struct.pack_into("<I", updated, 4, len(updated))
        chunks[index] = bytes(updated)
    existing_permissions = set()
    for chunk in chunks:
        if u16(chunk, 0) != 0x102 or strings[u32(chunk, 20)] != "uses-permission":
            continue
        start = 16 + u16(chunk, 24)
        for attr_index in range(u16(chunk, 28)):
            attr = chunk[start + attr_index * 20:start + (attr_index + 1) * 20]
            if u32(attr, 0) == indices[ANDROID] and u32(attr, 4) == indices["name"] and attr[15] == 3:
                existing_permissions.add(strings[u32(attr, 16)])
    additions = []
    for permission in permissions:
        if permission in existing_permissions:
            continue
        element, value = strings.index("uses-permission"), strings.index(permission)
        attr = struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], value, 8, 0, 3, value)
        additions.append(struct.pack("<HHIII", 0x102, 16, 56, 0, NO_INDEX) + struct.pack("<IIHHHHHH", NO_INDEX, element, 20, 20, 1, 0, 0, 0) + attr)
        additions.append(struct.pack("<HHIII", 0x103, 16, 24, 0, NO_INDEX) + struct.pack("<II", NO_INDEX, element))
    if additions:
        application_index = next(i for i, chunk in enumerate(chunks) if u16(chunk, 0) == 0x102 and strings[u32(chunk, 20)] == "application")
        chunks[application_index:application_index] = additions
    query_children = []
    if add_speech_query:
        action = strings.index(TTS_ACTION)
        attribute = struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], action, 8, 0, 3, action)
        action_start, action_end = element_tags(strings.index("action"), attribute)
        intent_start, intent_end = element_tags(strings.index("intent"))
        query_children.extend([intent_start, action_start, action_end, intent_end])
    if add_gms_query:
        # O login consulta o Play Services antes de abrir o seletor do Android.
        package = strings.index(GMS_PACKAGE)
        attribute = struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], package, 8, 0, 3, package)
        query_children.extend(element_tags(strings.index("package"), attribute))
    if query_children:
        query_index = next((i for i, chunk in enumerate(chunks)
                            if u16(chunk, 0) == 0x103 and strings[u32(chunk, 20)] == "queries"), None)
        if query_index is None:
            query_start, query_end = element_tags(strings.index("queries"))
            query_index = next(i for i, chunk in enumerate(chunks)
                               if u16(chunk, 0) == 0x102 and strings[u32(chunk, 20)] == "application")
            query_children = [query_start, *query_children, query_end]
        chunks[query_index:query_index] = query_children
    sort_attrs = lambda list_attrs: b"".join(sorted(list_attrs, key=lambda a: resources[u32(a, 4)] if u32(a, 4) < len(resources) and resources[u32(a, 4)] else NO_INDEX))
    app_components = []
    if add_reminder_receiver:
        recv_name = strings.index(reminder_receiver)
        recv_attrs = sort_attrs([
            struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], recv_name, 8, 0, 3, recv_name),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["exported"], NO_INDEX, 8, 0, 0x12, 0),
        ])
        recv_start, recv_end = element_tags(strings.index("receiver"), recv_attrs)
        app_components.extend([recv_start, recv_end])
    if add_notification_listener:
        svc_name = strings.index(notification_listener)
        svc_perm = strings.index(bind_listener_permission)
        svc_attrs = sort_attrs([
            struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], svc_name, 8, 0, 3, svc_name),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["permission"], svc_perm, 8, 0, 3, svc_perm),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["exported"], NO_INDEX, 8, 0, 0x12, 0xFFFFFFFF),
        ])
        svc_start, svc_end = element_tags(strings.index("service"), svc_attrs)
        filter_start, filter_end = element_tags(strings.index("intent-filter"))
        act_name = strings.index(listener_action)
        act_attr = struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], act_name, 8, 0, 3, act_name)
        act_start, act_end = element_tags(strings.index("action"), act_attr)
        app_components.extend([svc_start, filter_start, act_start, act_end, filter_end, svc_end])
    if add_wake_service:
        # FOREGROUND_SERVICE_TYPE_MICROPHONE = 0x80 (128)
        ws_name = strings.index(wake_service)
        ws_attrs = sort_attrs([
            struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], ws_name, 8, 0, 3, ws_name),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["exported"], NO_INDEX, 8, 0, 0x12, 0),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["foregroundServiceType"], NO_INDEX, 8, 0, 0x11, 0x80),
        ])
        ws_start, ws_end = element_tags(strings.index("service"), ws_attrs)
        app_components.extend([ws_start, ws_end])
    if add_dream_service:
        ds_name = strings.index(dream_service)
        ds_perm = strings.index(bind_dream_permission)
        ds_attrs = sort_attrs([
            struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], ds_name, 8, 0, 3, ds_name),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["permission"], ds_perm, 8, 0, 3, ds_perm),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["exported"], NO_INDEX, 8, 0, 0x12, 0xFFFFFFFF),
        ])
        ds_start, ds_end = element_tags(strings.index("service"), ds_attrs)
        f_start, f_end = element_tags(strings.index("intent-filter"))
        a_val = strings.index(dream_action)
        a_start, a_end = element_tags(strings.index("action"), struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], a_val, 8, 0, 3, a_val))
        c_val = strings.index(default_category)
        c_start, c_end = element_tags(strings.index("category"), struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], c_val, 8, 0, 3, c_val))
        app_components.extend([ds_start, f_start, a_start, a_end, c_start, c_end, f_end, ds_end])
    if add_voice_interaction:
        vis_name = strings.index(voice_interaction_service)
        vis_perm = strings.index(bind_voice_permission)
        vis_attrs = sort_attrs([
            struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], vis_name, 8, 0, 3, vis_name),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["permission"], vis_perm, 8, 0, 3, vis_perm),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["exported"], NO_INDEX, 8, 0, 0x12, 0xFFFFFFFF),
        ])
        vis_start, vis_end = element_tags(strings.index("service"), vis_attrs)
        vf_start, vf_end = element_tags(strings.index("intent-filter"))
        va_val = strings.index(voice_interaction_action)
        va_start, va_end = element_tags(strings.index("action"), struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], va_val, 8, 0, 3, va_val))
        app_components.extend([vis_start, vf_start, va_start, va_end, vf_end, vis_end])
    if add_voice_session:
        vss_name = strings.index(voice_session_service)
        vss_perm = strings.index(bind_voice_permission)
        vss_attrs = sort_attrs([
            struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], vss_name, 8, 0, 3, vss_name),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["permission"], vss_perm, 8, 0, 3, vss_perm),
            struct.pack("<IIIHBBI", indices[ANDROID], indices["exported"], NO_INDEX, 8, 0, 0x12, 0),
        ])
        vss_start, vss_end = element_tags(strings.index("service"), vss_attrs)
        app_components.extend([vss_start, vss_end])
    if add_assist_filter:
        act_end_idx = next((i for i, chunk in enumerate(chunks) if u16(chunk, 0) == 0x103 and strings[u32(chunk, 20)] == "activity"), None)
        if act_end_idx is not None:
            af_start, af_end = element_tags(strings.index("intent-filter"))
            aa_val = strings.index(assist_action)
            aa_start, aa_end = element_tags(strings.index("action"), struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], aa_val, 8, 0, 3, aa_val))
            ac_val = strings.index(default_category)
            ac_start, ac_end = element_tags(strings.index("category"), struct.pack("<IIIHBBI", indices[ANDROID], indices["name"], ac_val, 8, 0, 3, ac_val))
            chunks[act_end_idx:act_end_idx] = [af_start, aa_start, aa_end, ac_start, ac_end, af_end]
    if app_components:
        app_end_index = next(i for i, chunk in enumerate(chunks) if u16(chunk, 0) == 0x103 and strings[u32(chunk, 20)] == "application")
        chunks[app_end_index:app_end_index] = app_components
    result = bytearray(data[:8] + b"".join(chunks))
    struct.pack_into("<I", result, 4, len(result))
    return bytes(result)
