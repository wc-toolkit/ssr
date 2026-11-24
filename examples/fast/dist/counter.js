(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/binding/binding.js
  var Binding = class {
    /**
     * Creates a binding.
     * @param evaluate - Evaluates the binding.
     * @param policy - The security policy to associate with this binding.
     * @param isVolatile - Indicates whether the binding is volatile.
     */
    constructor(evaluate, policy, isVolatile = false) {
      this.evaluate = evaluate;
      this.policy = policy;
      this.isVolatile = isVolatile;
    }
  };

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/interfaces.js
  var Message;
  (function(Message2) {
    Message2[Message2["needsArrayObservation"] = 1101] = "needsArrayObservation";
    Message2[Message2["onlySetDOMPolicyOnce"] = 1201] = "onlySetDOMPolicyOnce";
    Message2[Message2["bindingInnerHTMLRequiresTrustedTypes"] = 1202] = "bindingInnerHTMLRequiresTrustedTypes";
    Message2[Message2["twoWayBindingRequiresObservables"] = 1203] = "twoWayBindingRequiresObservables";
    Message2[Message2["hostBindingWithoutHost"] = 1204] = "hostBindingWithoutHost";
    Message2[Message2["unsupportedBindingBehavior"] = 1205] = "unsupportedBindingBehavior";
    Message2[Message2["directCallToHTMLTagNotAllowed"] = 1206] = "directCallToHTMLTagNotAllowed";
    Message2[Message2["onlySetTemplatePolicyOnce"] = 1207] = "onlySetTemplatePolicyOnce";
    Message2[Message2["cannotSetTemplatePolicyAfterCompilation"] = 1208] = "cannotSetTemplatePolicyAfterCompilation";
    Message2[Message2["blockedByDOMPolicy"] = 1209] = "blockedByDOMPolicy";
    Message2[Message2["invalidHydrationAttributeMarker"] = 1210] = "invalidHydrationAttributeMarker";
    Message2[Message2["duplicateRenderInstruction"] = 1211] = "duplicateRenderInstruction";
    Message2[Message2["missingElementDefinition"] = 1401] = "missingElementDefinition";
    Message2[Message2["noRegistrationForContext"] = 1501] = "noRegistrationForContext";
    Message2[Message2["noFactoryForResolver"] = 1502] = "noFactoryForResolver";
    Message2[Message2["invalidResolverStrategy"] = 1503] = "invalidResolverStrategy";
    Message2[Message2["cannotAutoregisterDependency"] = 1504] = "cannotAutoregisterDependency";
    Message2[Message2["cannotResolveKey"] = 1505] = "cannotResolveKey";
    Message2[Message2["cannotConstructNativeFunction"] = 1506] = "cannotConstructNativeFunction";
    Message2[Message2["cannotJITRegisterNonConstructor"] = 1507] = "cannotJITRegisterNonConstructor";
    Message2[Message2["cannotJITRegisterIntrinsic"] = 1508] = "cannotJITRegisterIntrinsic";
    Message2[Message2["cannotJITRegisterInterface"] = 1509] = "cannotJITRegisterInterface";
    Message2[Message2["invalidResolver"] = 1510] = "invalidResolver";
    Message2[Message2["invalidKey"] = 1511] = "invalidKey";
    Message2[Message2["noDefaultResolver"] = 1512] = "noDefaultResolver";
    Message2[Message2["cyclicDependency"] = 1513] = "cyclicDependency";
    Message2[Message2["connectUpdateRequiresController"] = 1514] = "connectUpdateRequiresController";
  })(Message || (Message = {}));
  var isFunction = (object) => typeof object === "function";
  var isString = (object) => typeof object === "string";
  var noop = () => void 0;

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/platform.js
  var debugMessages = /* @__PURE__ */ Object.create(null);
  var FAST = {
    /**
     * Sends a warning to the developer.
     * @param code - The warning code to send.
     * @param values - Values relevant for the warning message.
     */
    warn(_code, _values) {
    },
    /**
     * Creates an error from a code.
     * @param code - The error code.
     * @param values - Values relevant for the error message.
     */
    error(code, _values) {
      return new Error(`Error ${code}`);
    },
    /**
     * Adds debug messages for errors and warnings.
     * @param messages - The message dictionary to add.
     */
    addMessages(messages) {
      Object.assign(debugMessages, messages);
    }
  };
  var emptyArray = Object.freeze([]);
  function createTypeRegistry() {
    const typeToDefinition = /* @__PURE__ */ new Map();
    return Object.freeze({
      register(definition) {
        if (typeToDefinition.has(definition.type)) {
          return false;
        }
        typeToDefinition.set(definition.type, definition);
        return true;
      },
      getByType(key) {
        return typeToDefinition.get(key);
      },
      getForInstance(object) {
        if (object === null || object === void 0) {
          return void 0;
        }
        return typeToDefinition.get(object.constructor);
      }
    });
  }
  function createMetadataLocator() {
    const metadataLookup = /* @__PURE__ */ new WeakMap();
    return function(target) {
      let metadata = metadataLookup.get(target);
      if (metadata === void 0) {
        let currentTarget = Reflect.getPrototypeOf(target);
        while (metadata === void 0 && currentTarget !== null) {
          metadata = metadataLookup.get(currentTarget);
          currentTarget = Reflect.getPrototypeOf(currentTarget);
        }
        metadata = metadata === void 0 ? [] : metadata.slice(0);
        metadataLookup.set(target, metadata);
      }
      return metadata;
    };
  }
  function makeSerializationNoop(type) {
    type.prototype.toJSON = noop;
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/binding/one-time.js
  var OneTimeBinding = class extends Binding {
    createObserver() {
      return this;
    }
    bind(controller) {
      return this.evaluate(controller.source, controller.context);
    }
  };
  makeSerializationNoop(OneTimeBinding);
  function oneTime(expression, policy) {
    return new OneTimeBinding(expression, policy);
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/observation/notifier.js
  var SubscriberSet = class {
    /**
     * Creates an instance of SubscriberSet for the specified subject.
     * @param subject - The subject that subscribers will receive notifications from.
     * @param initialSubscriber - An initial subscriber to changes.
     */
    constructor(subject, initialSubscriber) {
      this.sub1 = void 0;
      this.sub2 = void 0;
      this.spillover = void 0;
      this.subject = subject;
      this.sub1 = initialSubscriber;
    }
    /**
     * Checks whether the provided subscriber has been added to this set.
     * @param subscriber - The subscriber to test for inclusion in this set.
     */
    has(subscriber) {
      return this.spillover === void 0 ? this.sub1 === subscriber || this.sub2 === subscriber : this.spillover.indexOf(subscriber) !== -1;
    }
    /**
     * Subscribes to notification of changes in an object's state.
     * @param subscriber - The object that is subscribing for change notification.
     */
    subscribe(subscriber) {
      const spillover = this.spillover;
      if (spillover === void 0) {
        if (this.has(subscriber)) {
          return;
        }
        if (this.sub1 === void 0) {
          this.sub1 = subscriber;
          return;
        }
        if (this.sub2 === void 0) {
          this.sub2 = subscriber;
          return;
        }
        this.spillover = [this.sub1, this.sub2, subscriber];
        this.sub1 = void 0;
        this.sub2 = void 0;
      } else {
        const index = spillover.indexOf(subscriber);
        if (index === -1) {
          spillover.push(subscriber);
        }
      }
    }
    /**
     * Unsubscribes from notification of changes in an object's state.
     * @param subscriber - The object that is unsubscribing from change notification.
     */
    unsubscribe(subscriber) {
      const spillover = this.spillover;
      if (spillover === void 0) {
        if (this.sub1 === subscriber) {
          this.sub1 = void 0;
        } else if (this.sub2 === subscriber) {
          this.sub2 = void 0;
        }
      } else {
        const index = spillover.indexOf(subscriber);
        if (index !== -1) {
          spillover.splice(index, 1);
        }
      }
    }
    /**
     * Notifies all subscribers.
     * @param args - Data passed along to subscribers during notification.
     */
    notify(args) {
      const spillover = this.spillover;
      const subject = this.subject;
      if (spillover === void 0) {
        const sub1 = this.sub1;
        const sub2 = this.sub2;
        if (sub1 !== void 0) {
          sub1.handleChange(subject, args);
        }
        if (sub2 !== void 0) {
          sub2.handleChange(subject, args);
        }
      } else {
        for (let i = 0, ii = spillover.length; i < ii; ++i) {
          spillover[i].handleChange(subject, args);
        }
      }
    }
  };
  var PropertyChangeNotifier = class {
    /**
     * Creates an instance of PropertyChangeNotifier for the specified subject.
     * @param subject - The object that subscribers will receive notifications for.
     */
    constructor(subject) {
      this.subscribers = {};
      this.subjectSubscribers = null;
      this.subject = subject;
    }
    /**
     * Notifies all subscribers, based on the specified property.
     * @param propertyName - The property name, passed along to subscribers during notification.
     */
    notify(propertyName) {
      var _a3, _b2;
      (_a3 = this.subscribers[propertyName]) === null || _a3 === void 0 ? void 0 : _a3.notify(propertyName);
      (_b2 = this.subjectSubscribers) === null || _b2 === void 0 ? void 0 : _b2.notify(propertyName);
    }
    /**
     * Subscribes to notification of changes in an object's state.
     * @param subscriber - The object that is subscribing for change notification.
     * @param propertyToWatch - The name of the property that the subscriber is interested in watching for changes.
     */
    subscribe(subscriber, propertyToWatch) {
      var _a3, _b2;
      let subscribers;
      if (propertyToWatch) {
        subscribers = (_a3 = this.subscribers[propertyToWatch]) !== null && _a3 !== void 0 ? _a3 : this.subscribers[propertyToWatch] = new SubscriberSet(this.subject);
      } else {
        subscribers = (_b2 = this.subjectSubscribers) !== null && _b2 !== void 0 ? _b2 : this.subjectSubscribers = new SubscriberSet(this.subject);
      }
      subscribers.subscribe(subscriber);
    }
    /**
     * Unsubscribes from notification of changes in an object's state.
     * @param subscriber - The object that is unsubscribing from change notification.
     * @param propertyToUnwatch - The name of the property that the subscriber is no longer interested in watching.
     */
    unsubscribe(subscriber, propertyToUnwatch) {
      var _a3, _b2;
      if (propertyToUnwatch) {
        (_a3 = this.subscribers[propertyToUnwatch]) === null || _a3 === void 0 ? void 0 : _a3.unsubscribe(subscriber);
      } else {
        (_b2 = this.subjectSubscribers) === null || _b2 === void 0 ? void 0 : _b2.unsubscribe(subscriber);
      }
    }
  };

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/observation/update-queue.js
  var tasks = [];
  var pendingErrors = [];
  var rAF = globalThis.requestAnimationFrame;
  var updateAsync = true;
  function throwFirstError() {
    if (pendingErrors.length) {
      throw pendingErrors.shift();
    }
  }
  function tryRunTask(task) {
    try {
      task.call();
    } catch (error) {
      if (updateAsync) {
        pendingErrors.push(error);
        setTimeout(throwFirstError, 0);
      } else {
        tasks.length = 0;
        throw error;
      }
    }
  }
  function process() {
    const capacity = 1024;
    let index = 0;
    while (index < tasks.length) {
      tryRunTask(tasks[index]);
      index++;
      if (index > capacity) {
        for (let scan = 0, newLength = tasks.length - index; scan < newLength; scan++) {
          tasks[scan] = tasks[scan + index];
        }
        tasks.length -= index;
        index = 0;
      }
    }
    tasks.length = 0;
  }
  function enqueue(callable) {
    tasks.push(callable);
    if (tasks.length < 2) {
      updateAsync ? rAF(process) : process();
    }
  }
  var Updates = Object.freeze({
    enqueue,
    next: () => new Promise(enqueue),
    process,
    setMode: (isAsync) => updateAsync = isAsync
  });

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/observation/observable.js
  var SourceLifetime = Object.freeze({
    /**
     * The source to controller lifetime relationship is unknown.
     */
    unknown: void 0,
    /**
     * The source and controller lifetimes are coupled to one another.
     * They can/will be GC'd together.
     */
    coupled: 1
  });
  var Observable = (() => {
    const queueUpdate = Updates.enqueue;
    const volatileRegex = /(:|&&|\|\||if|\?\.)/;
    const notifierLookup = /* @__PURE__ */ new WeakMap();
    let watcher = void 0;
    let createArrayObserver = (array) => {
      throw FAST.error(Message.needsArrayObservation);
    };
    function getNotifier(source) {
      var _a3;
      let found = (_a3 = source.$fastController) !== null && _a3 !== void 0 ? _a3 : notifierLookup.get(source);
      if (found === void 0) {
        Array.isArray(source) ? found = createArrayObserver(source) : notifierLookup.set(source, found = new PropertyChangeNotifier(source));
      }
      return found;
    }
    const getAccessors = createMetadataLocator();
    class DefaultObservableAccessor {
      constructor(name) {
        this.name = name;
        this.field = `_${name}`;
        this.callback = `${name}Changed`;
      }
      getValue(source) {
        if (watcher !== void 0) {
          watcher.watch(source, this.name);
        }
        return source[this.field];
      }
      setValue(source, newValue) {
        const field = this.field;
        const oldValue = source[field];
        if (oldValue !== newValue) {
          source[field] = newValue;
          const callback = source[this.callback];
          if (isFunction(callback)) {
            callback.call(source, oldValue, newValue);
          }
          getNotifier(source).notify(this.name);
        }
      }
    }
    class ExpressionNotifierImplementation extends SubscriberSet {
      constructor(expression, initialSubscriber, isVolatileBinding = false) {
        super(expression, initialSubscriber);
        this.expression = expression;
        this.isVolatileBinding = isVolatileBinding;
        this.needsRefresh = true;
        this.needsQueue = true;
        this.isAsync = true;
        this.first = this;
        this.last = null;
        this.propertySource = void 0;
        this.propertyName = void 0;
        this.notifier = void 0;
        this.next = void 0;
      }
      setMode(isAsync) {
        this.isAsync = this.needsQueue = isAsync;
      }
      bind(controller) {
        const value = this.observe(controller.source, controller.context);
        if (!controller.isBound && this.requiresUnbind(controller)) {
          controller.onUnbind(this);
        }
        return value;
      }
      requiresUnbind(controller) {
        return controller.sourceLifetime !== SourceLifetime.coupled || this.first !== this.last || this.first.propertySource !== controller.source;
      }
      unbind(controller) {
        this.dispose();
      }
      observe(source, context) {
        if (this.needsRefresh && this.last !== null) {
          this.dispose();
        }
        const previousWatcher = watcher;
        watcher = this.needsRefresh ? this : void 0;
        this.needsRefresh = this.isVolatileBinding;
        let result;
        try {
          result = this.expression(source, context);
        } finally {
          watcher = previousWatcher;
        }
        return result;
      }
      // backwards compat with v1 kernel
      disconnect() {
        this.dispose();
      }
      dispose() {
        if (this.last !== null) {
          let current = this.first;
          while (current !== void 0) {
            current.notifier.unsubscribe(this, current.propertyName);
            current = current.next;
          }
          this.last = null;
          this.needsRefresh = this.needsQueue = this.isAsync;
        }
      }
      watch(propertySource, propertyName) {
        const prev = this.last;
        const notifier = getNotifier(propertySource);
        const current = prev === null ? this.first : {};
        current.propertySource = propertySource;
        current.propertyName = propertyName;
        current.notifier = notifier;
        notifier.subscribe(this, propertyName);
        if (prev !== null) {
          if (!this.needsRefresh) {
            let prevValue;
            watcher = void 0;
            prevValue = prev.propertySource[prev.propertyName];
            watcher = this;
            if (propertySource === prevValue) {
              this.needsRefresh = true;
            }
          }
          prev.next = current;
        }
        this.last = current;
      }
      handleChange() {
        if (this.needsQueue) {
          this.needsQueue = false;
          queueUpdate(this);
        } else if (!this.isAsync) {
          this.call();
        }
      }
      call() {
        if (this.last !== null) {
          this.needsQueue = this.isAsync;
          this.notify(this);
        }
      }
      *records() {
        let next2 = this.first;
        while (next2 !== void 0) {
          yield next2;
          next2 = next2.next;
        }
      }
    }
    makeSerializationNoop(ExpressionNotifierImplementation);
    return Object.freeze({
      /**
       * @internal
       * @param factory - The factory used to create array observers.
       */
      setArrayObserverFactory(factory) {
        createArrayObserver = factory;
      },
      /**
       * Gets a notifier for an object or Array.
       * @param source - The object or Array to get the notifier for.
       */
      getNotifier,
      /**
       * Records a property change for a source object.
       * @param source - The object to record the change against.
       * @param propertyName - The property to track as changed.
       */
      track(source, propertyName) {
        watcher && watcher.watch(source, propertyName);
      },
      /**
       * Notifies watchers that the currently executing property getter or function is volatile
       * with respect to its observable dependencies.
       */
      trackVolatile() {
        watcher && (watcher.needsRefresh = true);
      },
      /**
       * Notifies subscribers of a source object of changes.
       * @param source - the object to notify of changes.
       * @param args - The change args to pass to subscribers.
       */
      notify(source, args) {
        getNotifier(source).notify(args);
      },
      /**
       * Defines an observable property on an object or prototype.
       * @param target - The target object to define the observable on.
       * @param nameOrAccessor - The name of the property to define as observable;
       * or a custom accessor that specifies the property name and accessor implementation.
       */
      defineProperty(target, nameOrAccessor) {
        if (isString(nameOrAccessor)) {
          nameOrAccessor = new DefaultObservableAccessor(nameOrAccessor);
        }
        getAccessors(target).push(nameOrAccessor);
        Reflect.defineProperty(target, nameOrAccessor.name, {
          enumerable: true,
          get() {
            return nameOrAccessor.getValue(this);
          },
          set(newValue) {
            nameOrAccessor.setValue(this, newValue);
          }
        });
      },
      /**
       * Finds all the observable accessors defined on the target,
       * including its prototype chain.
       * @param target - The target object to search for accessor on.
       */
      getAccessors,
      /**
       * Creates a {@link ExpressionNotifier} that can watch the
       * provided {@link Expression} for changes.
       * @param expression - The binding to observe.
       * @param initialSubscriber - An initial subscriber to changes in the binding value.
       * @param isVolatileBinding - Indicates whether the binding's dependency list must be re-evaluated on every value evaluation.
       */
      binding(expression, initialSubscriber, isVolatileBinding = this.isVolatileBinding(expression)) {
        return new ExpressionNotifierImplementation(expression, initialSubscriber, isVolatileBinding);
      },
      /**
       * Determines whether a binding expression is volatile and needs to have its dependency list re-evaluated
       * on every evaluation of the value.
       * @param expression - The binding to inspect.
       */
      isVolatileBinding(expression) {
        return volatileRegex.test(expression.toString());
      }
    });
  })();
  var contextEvent = /* @__PURE__ */ (() => {
    let current = null;
    return {
      get() {
        return current;
      },
      set(event) {
        current = event;
      }
    };
  })();
  var ExecutionContext = Object.freeze({
    /**
     * A default execution context.
     */
    default: {
      index: 0,
      length: 0,
      get event() {
        return ExecutionContext.getEvent();
      },
      eventDetail() {
        return this.event.detail;
      },
      eventTarget() {
        return this.event.target;
      }
    },
    /**
     * Gets the current event.
     * @returns An event object.
     */
    getEvent() {
      return contextEvent.get();
    },
    /**
     * Sets the current event.
     * @param event - An event object.
     */
    setEvent(event) {
      contextEvent.set(event);
    }
  });

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/binding/one-way.js
  var OneWayBinding = class extends Binding {
    createObserver(subscriber) {
      return Observable.binding(this.evaluate, subscriber, this.isVolatile);
    }
  };
  function oneWay(expression, policy, isVolatile = Observable.isVolatileBinding(expression)) {
    return new OneWayBinding(expression, policy, isVolatile);
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/dom-aspect.js
  var DOMAspect = Object.freeze({
    /**
     * Not aspected.
     */
    none: 0,
    /**
     * An attribute.
     */
    attribute: 1,
    /**
     * A boolean attribute.
     */
    booleanAttribute: 2,
    /**
     * A property.
     */
    property: 3,
    /**
     * Content
     */
    content: 4,
    /**
     * A token list.
     */
    tokenList: 5,
    /**
     * An event.
     */
    event: 6
  });

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/dom-policy-defaults.js
  var surroundingWhitespaceAndControlChars = /^[\u0000-\u0020\u007F]+|[\u0000-\u0020\u007F]+$/g;
  var whitespaceAndControlChars = /[\u0000-\u0020\u007F]+/g;
  var unsafeURLProtocol = /^(?:javascript|vbscript|data):/;
  function trimURL(value) {
    return value.replace(surroundingWhitespaceAndControlChars, "");
  }
  function decodeURL(value) {
    try {
      return decodeURIComponent(value);
    } catch (_a3) {
      return value;
    }
  }
  function hasUnsafeURLProtocol(value) {
    let normalized = trimURL(value);
    for (let i = 0; i < 3; ++i) {
      const decoded = decodeURL(normalized);
      if (decoded === normalized) {
        break;
      }
      normalized = trimURL(decoded);
    }
    normalized = normalized.replace(whitespaceAndControlChars, "").toLowerCase();
    return unsafeURLProtocol.test(normalized);
  }
  function sanitizeURL(value) {
    const trimmed = trimURL(value);
    return hasUnsafeURLProtocol(trimmed) ? "" : trimmed;
  }
  function safeURL(tagName, aspect, aspectName, sink) {
    return (target, name, value, ...rest) => {
      if (value !== null && value !== void 0) {
        value = sanitizeURL(`${value}`);
      }
      sink(target, name, value, ...rest);
    };
  }
  function block(tagName, aspect, aspectName, sink) {
    throw FAST.error(Message.blockedByDOMPolicy, {
      aspectName,
      tagName: tagName !== null && tagName !== void 0 ? tagName : "text"
    });
  }
  var sharedElementGuards = {
    "a.href": safeURL,
    "area.href": safeURL,
    "embed.src": block,
    "form.action": safeURL,
    "frame.src": safeURL,
    "iframe.src": safeURL,
    "iframe.srcdoc": block,
    "link.href": block,
    "object.data": block,
    "script.src": block,
    "script.text": block
  };
  var attributeElementGuards = {
    "button.formaction": safeURL,
    "input.formaction": safeURL,
    "object.codebase": block
  };
  var propertyElementGuards = {
    "button.formAction": safeURL,
    "input.formAction": safeURL,
    "object.codeBase": block,
    "script.innerText": block,
    "script.textContent": block,
    "style.innerText": block,
    "style.textContent": block
  };
  function getDefaultElementGuard(tagName, aspect, aspectName) {
    var _a3;
    const guards = aspect === DOMAspect.attribute ? attributeElementGuards : aspect === DOMAspect.property ? propertyElementGuards : void 0;
    if (guards) {
      const key = `${tagName}.${aspectName}`;
      return (_a3 = guards[key]) !== null && _a3 !== void 0 ? _a3 : sharedElementGuards[key];
    }
  }
  var blockedEvents = {
    onabort: block,
    onauxclick: block,
    onbeforeinput: block,
    onbeforematch: block,
    onblur: block,
    oncancel: block,
    oncanplay: block,
    oncanplaythrough: block,
    onchange: block,
    onclick: block,
    onclose: block,
    oncontextlost: block,
    oncontextmenu: block,
    oncontextrestored: block,
    oncopy: block,
    oncuechange: block,
    oncut: block,
    ondblclick: block,
    ondrag: block,
    ondragend: block,
    ondragenter: block,
    ondragleave: block,
    ondragover: block,
    ondragstart: block,
    ondrop: block,
    ondurationchange: block,
    onemptied: block,
    onended: block,
    onerror: block,
    onfocus: block,
    onformdata: block,
    oninput: block,
    oninvalid: block,
    onkeydown: block,
    onkeypress: block,
    onkeyup: block,
    onload: block,
    onloadeddata: block,
    onloadedmetadata: block,
    onloadstart: block,
    onmousedown: block,
    onmouseenter: block,
    onmouseleave: block,
    onmousemove: block,
    onmouseout: block,
    onmouseover: block,
    onmouseup: block,
    onpaste: block,
    onpause: block,
    onplay: block,
    onplaying: block,
    onprogress: block,
    onratechange: block,
    onreset: block,
    onresize: block,
    onscroll: block,
    onsecuritypolicyviolation: block,
    onseeked: block,
    onseeking: block,
    onselect: block,
    onslotchange: block,
    onstalled: block,
    onsubmit: block,
    onsuspend: block,
    ontimeupdate: block,
    ontoggle: block,
    onvolumechange: block,
    onwaiting: block,
    onwebkitanimationend: block,
    onwebkitanimationiteration: block,
    onwebkitanimationstart: block,
    onwebkittransitionend: block,
    onwheel: block
  };
  function getDefaultAspectGuard(aspect, aspectName) {
    if (aspect === DOMAspect.property && aspectName === "innerHTML") {
      return block;
    }
    if (aspect === DOMAspect.attribute || aspect === DOMAspect.property || aspect === DOMAspect.event) {
      return blockedEvents[aspectName];
    }
  }
  function protectDOMSink(tagName, aspect, aspectName, sink) {
    var _a3;
    const guard = (_a3 = getDefaultElementGuard((tagName !== null && tagName !== void 0 ? tagName : "").toLowerCase(), aspect, aspectName)) !== null && _a3 !== void 0 ? _a3 : getDefaultAspectGuard(aspect, aspectName);
    return guard ? guard(tagName, aspect, aspectName, sink) : sink;
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/dom.js
  var createHTML = (html2) => html2;
  var fastTrustedType = globalThis.trustedTypes ? globalThis.trustedTypes.createPolicy("fast-html", { createHTML }) : { createHTML };
  var fastPolicy = Object.freeze({
    createHTML(value) {
      return fastTrustedType.createHTML(value);
    },
    protect: protectDOMSink
  });
  var defaultPolicy = fastPolicy;
  var DOM = Object.freeze({
    /**
     * Gets the dom policy used by the templating system.
     */
    get policy() {
      return defaultPolicy;
    },
    /**
     * Sets the dom policy used by the templating system.
     * @param policy - The policy to set.
     * @remarks
     * This API can only be called once, for security reasons. It should be
     * called by the application developer at the start of their program.
     */
    setPolicy(value) {
      if (defaultPolicy !== fastPolicy) {
        throw FAST.error(Message.onlySetDOMPolicyOnce);
      }
      defaultPolicy = value;
    },
    /**
     * Sets an attribute value on an element.
     * @param element - The element to set the attribute value on.
     * @param attributeName - The attribute name to set.
     * @param value - The value of the attribute to set.
     * @remarks
     * If the value is `null` or `undefined`, the attribute is removed, otherwise
     * it is set to the provided value using the standard `setAttribute` API.
     */
    setAttribute(element, attributeName, value) {
      value === null || value === void 0 ? element.removeAttribute(attributeName) : element.setAttribute(attributeName, value);
    },
    /**
     * Sets a boolean attribute value.
     * @param element - The element to set the boolean attribute value on.
     * @param attributeName - The attribute name to set.
     * @param value - The value of the attribute to set.
     * @remarks
     * If the value is true, the attribute is added; otherwise it is removed.
     */
    setBooleanAttribute(element, attributeName, value) {
      value ? element.setAttribute(attributeName, "") : element.removeAttribute(attributeName);
    }
  });

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/components/attributes.js
  var booleanMode = "boolean";
  var reflectMode = "reflect";
  var AttributeConfiguration = Object.freeze({
    /**
     * Locates all attribute configurations associated with a type.
     */
    locate: createMetadataLocator()
  });
  var booleanConverter = {
    toView(value) {
      return value ? "" : null;
    },
    fromView(value) {
      return !!value;
    }
  };
  var AttributeDefinition = class _AttributeDefinition {
    /**
     * Creates an instance of AttributeDefinition.
     * @param Owner - The class constructor that owns this attribute.
     * @param name - The name of the property associated with the attribute.
     * @param attribute - The name of the attribute in HTML.
     * @param mode - The {@link AttributeMode} that describes the behavior of this attribute.
     * @param converter - A {@link ValueConverter} that integrates with the property getter/setter
     * to convert values to and from a DOM string.
     */
    constructor(Owner, name, attribute = name.toLowerCase(), mode = reflectMode, converter) {
      this.guards = /* @__PURE__ */ new Set();
      this.Owner = Owner;
      this.name = name;
      this.attribute = attribute;
      this.mode = mode;
      this.converter = converter;
      this.fieldName = `_${name}`;
      this.callbackName = `${name}Changed`;
      this.hasCallback = this.callbackName in Owner.prototype;
      if (mode === booleanMode && converter === void 0) {
        this.converter = booleanConverter;
      }
    }
    /**
     * Sets the value of the attribute/property on the source element.
     * @param source - The source element to access.
     * @param newValue - The value to set the attribute/property to.
     */
    setValue(source, newValue) {
      const oldValue = source[this.fieldName];
      const converter = this.converter;
      if (converter !== void 0) {
        newValue = converter.fromView(newValue);
      }
      if (oldValue !== newValue) {
        source[this.fieldName] = newValue;
        this.tryReflectToAttribute(source);
        if (this.hasCallback) {
          source[this.callbackName](oldValue, newValue);
        }
        source.$fastController.notify(this.name);
      }
    }
    /**
     * Gets the value of the attribute/property on the source element.
     * @param source - The source element to access.
     */
    getValue(source) {
      Observable.track(source, this.name);
      return source[this.fieldName];
    }
    /** @internal */
    onAttributeChangedCallback(element, value) {
      if (this.guards.has(element)) {
        return;
      }
      this.guards.add(element);
      if (this.mode === booleanMode) {
        this.setValue(element, value !== null);
      } else {
        this.setValue(element, value);
      }
      this.guards.delete(element);
    }
    tryReflectToAttribute(element) {
      const mode = this.mode;
      const guards = this.guards;
      if (guards.has(element) || mode === "fromView") {
        return;
      }
      Updates.enqueue(() => {
        guards.add(element);
        const latestValue = element[this.fieldName];
        switch (mode) {
          case reflectMode: {
            const converter = this.converter;
            DOM.setAttribute(element, this.attribute, converter !== void 0 ? converter.toView(latestValue) : latestValue);
            break;
          }
          case booleanMode:
            DOM.setBooleanAttribute(element, this.attribute, latestValue);
            break;
        }
        guards.delete(element);
      });
    }
    /**
     * Collects all attribute definitions associated with the owner.
     * @param Owner - The class constructor to collect attribute for.
     * @param attributeLists - Any existing attributes to collect and merge with those associated with the owner.
     * @internal
     */
    static collect(Owner, ...attributeLists) {
      const attributes = [];
      attributeLists.push(AttributeConfiguration.locate(Owner));
      for (let i = 0, ii = attributeLists.length; i < ii; ++i) {
        const list = attributeLists[i];
        if (list === void 0) {
          continue;
        }
        for (let j = 0, jj = list.length; j < jj; ++j) {
          const config = list[j];
          if (isString(config)) {
            attributes.push(new _AttributeDefinition(Owner, config));
          } else {
            attributes.push(new _AttributeDefinition(Owner, config.property, config.attribute, config.mode, config.converter));
          }
        }
      }
      return attributes;
    }
  };
  function attr(configOrTarget, prop) {
    let config;
    function decorator($target, $prop) {
      if (arguments.length > 1) {
        config.property = $prop;
      }
      AttributeConfiguration.locate($target.constructor).push(config);
    }
    if (arguments.length > 1) {
      config = {};
      decorator(configOrTarget, prop);
      return;
    }
    config = configOrTarget === void 0 ? {} : configOrTarget;
    return decorator;
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/styles/element-styles.js
  var DefaultStyleStrategy;
  function reduceStyles(styles) {
    return styles.reduce((reduced, current) => {
      if (current instanceof ElementStyles) {
        reduced.push(...reduceStyles(current.styles));
      } else {
        reduced.push(current);
      }
      return reduced;
    }, []);
  }
  var ElementStyles = class _ElementStyles {
    /**
     * Gets the StyleStrategy associated with these element styles.
     */
    get strategy() {
      if (this._strategy === null) {
        if (!DefaultStyleStrategy) {
          _ElementStyles.setDefaultStrategy(_ElementStyles.supportsAdoptedStyleSheets ? createAdoptedSheetsStrategy() : createStyleElementStrategy());
        }
        this.withStrategy(DefaultStyleStrategy);
      }
      return this._strategy;
    }
    /**
     * Creates an instance of ElementStyles.
     * @param styles - The styles that will be associated with elements.
     */
    constructor(styles) {
      this.styles = styles;
      this.targets = /* @__PURE__ */ new WeakSet();
      this._strategy = null;
    }
    /** @internal */
    addStylesTo(target) {
      this.strategy.addStylesTo(target);
      this.targets.add(target);
    }
    /** @internal */
    removeStylesFrom(target) {
      this.strategy.removeStylesFrom(target);
      this.targets.delete(target);
    }
    /** @internal */
    isAttachedTo(target) {
      return this.targets.has(target);
    }
    /**
     * Sets the strategy that handles adding/removing these styles for an element.
     * @param strategy - The strategy to use.
     */
    withStrategy(Strategy) {
      this._strategy = new Strategy(reduceStyles(this.styles));
      return this;
    }
    /**
     * Sets the default strategy type to use when creating style strategies.
     * @param Strategy - The strategy type to construct.
     */
    static setDefaultStrategy(Strategy) {
      DefaultStyleStrategy = Strategy;
    }
    /**
     * Normalizes a set of composable style options.
     * @param styles - The style options to normalize.
     * @returns A singular ElementStyles instance or undefined.
     */
    static normalize(styles) {
      return styles === void 0 ? void 0 : Array.isArray(styles) ? new _ElementStyles(styles) : styles instanceof _ElementStyles ? styles : new _ElementStyles([styles]);
    }
  };
  ElementStyles.supportsAdoptedStyleSheets = Array.isArray(document.adoptedStyleSheets) && "replace" in CSSStyleSheet.prototype;
  function createAdoptedSheetsStrategy() {
    const cache = /* @__PURE__ */ new Map();
    return class FallbackAdoptedSheetsStrategy {
      constructor(styles) {
        this.sheets = styles.map((x) => {
          if (x instanceof CSSStyleSheet) {
            return x;
          }
          let sheet = cache.get(x);
          if (sheet === void 0) {
            sheet = new CSSStyleSheet();
            sheet.replaceSync(x);
            cache.set(x, sheet);
          }
          return sheet;
        });
      }
      addStylesTo(target) {
        const t = target;
        t.adoptedStyleSheets = [...t.adoptedStyleSheets, ...this.sheets];
      }
      removeStylesFrom(target) {
        const t = target;
        t.adoptedStyleSheets = t.adoptedStyleSheets.filter((x) => this.sheets.indexOf(x) === -1);
      }
    };
  }
  var fallbackStyleId = 0;
  function createStyleElementStrategy() {
    return class FallbackStyleElementStrategy {
      constructor(styles) {
        this.styles = styles;
        this.styleClass = `fast-${++fallbackStyleId}`;
      }
      addStylesTo(target) {
        const t = target === document ? document.body : target;
        for (let i = 0; i < this.styles.length; i++) {
          const element = document.createElement("style");
          element.innerHTML = this.styles[i];
          element.className = this.styleClass;
          t.append(element);
        }
      }
      removeStylesFrom(target) {
        const t = target === document ? document.body : target;
        const styles = t.querySelectorAll(`.${this.styleClass}`);
        for (let i = 0, ii = styles.length; i < ii; ++i) {
          t.removeChild(styles[i]);
        }
      }
    };
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/components/element-registration.js
  var ElementRegistration = {
    define(name, type, options, registry2, wasDefined) {
      registry2.define(name, type, options);
    }
  };

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/components/fast-element-registry.js
  var globalRegisteredTypes = {};
  var registeredTypesByRegistry = /* @__PURE__ */ new WeakMap();
  var typeRegistry = createTypeRegistry();
  var definitionInstances = /* @__PURE__ */ new WeakMap();
  var instanceRefs = /* @__PURE__ */ new WeakMap();
  var fastElementRegistry = Object.freeze({
    register(definition) {
      if (!typeRegistry.register(definition)) {
        return false;
      }
      const registeredTypes = getRegisteredTypes(definition.registry);
      if (!Object.prototype.hasOwnProperty.call(registeredTypes, definition.name)) {
        Observable.defineProperty(registeredTypes, definition.name);
      }
      registeredTypes[definition.name] = definition.type;
      return true;
    },
    getByType: typeRegistry.getByType,
    getForInstance: typeRegistry.getForInstance,
    whenRegistered
  });
  function getRegisteredTypes(registry2 = customElements) {
    if (registry2 === customElements) {
      return globalRegisteredTypes;
    }
    let registeredTypes = registeredTypesByRegistry.get(registry2);
    if (!registeredTypes) {
      registeredTypes = {};
      registeredTypesByRegistry.set(registry2, registeredTypes);
    }
    return registeredTypes;
  }
  function getDefinitionForType(type) {
    return type === void 0 ? void 0 : fastElementRegistry.getByType(type);
  }
  function whenRegistered(name, registry2 = customElements) {
    const registeredTypes = getRegisteredTypes(registry2);
    if (!Object.prototype.hasOwnProperty.call(registeredTypes, name)) {
      Observable.defineProperty(registeredTypes, name);
    }
    const definition = getDefinitionForType(registeredTypes[name]);
    if (definition !== void 0) {
      return Promise.resolve(definition);
    }
    return new Promise((resolve) => {
      const notifier = Observable.getNotifier(registeredTypes);
      const subscriber = {
        handleChange: () => {
          const definition2 = getDefinitionForType(registeredTypes[name]);
          if (definition2 === void 0) {
            return;
          }
          notifier.unsubscribe(subscriber, name);
          resolve(definition2);
        }
      };
      notifier.subscribe(subscriber, name);
    });
  }
  function trackFASTElementInstance(definition, instance) {
    if (instanceRefs.has(instance)) {
      return false;
    }
    let instances = definitionInstances.get(definition);
    const isFirstInstance = instances === void 0;
    if (instances === void 0) {
      instances = /* @__PURE__ */ new Set();
      definitionInstances.set(definition, instances);
    }
    const ref = new WeakRef(instance);
    instances.add(ref);
    instanceRefs.set(instance, ref);
    return isFirstInstance;
  }
  function trackedFASTElementInstances(definition, callback) {
    const instances = definitionInstances.get(definition);
    if (instances === void 0) {
      return;
    }
    definitionInstances.delete(definition);
    for (const ref of instances) {
      const instance = ref.deref();
      if (instance !== void 0) {
        callback(instance);
      }
    }
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/components/fast-definitions.js
  var defaultShadowOptions = { mode: "open" };
  var defaultElementOptions = {};
  var fastElementBaseTypes = /* @__PURE__ */ new Set();
  var templateResolvers = /* @__PURE__ */ new WeakMap();
  var pendingTemplateResolutions = /* @__PURE__ */ new WeakMap();
  var templateResolutionErrors = /* @__PURE__ */ new WeakMap();
  var extensionRegistries = /* @__PURE__ */ new WeakMap();
  var lateAttributeLookups = /* @__PURE__ */ new WeakMap();
  function isFASTElementTemplateResolver(value) {
    return isFunction(value);
  }
  function isPromiseLike(value) {
    return typeof (value === null || value === void 0 ? void 0 : value.then) === "function";
  }
  function finalizeResolvedTemplate(definition, template2) {
    pendingTemplateResolutions.delete(definition);
    if (definition.template === void 0 && template2 !== void 0) {
      definition.template = template2;
    }
    if (definition.template !== void 0) {
      templateResolutionErrors.delete(definition);
      templateResolvers.delete(definition);
      return definition.template;
    }
    return void 0;
  }
  function applyFASTElementExtensions(definition, registry2 = definition.registry, extensions) {
    if (!(extensions === null || extensions === void 0 ? void 0 : extensions.length)) {
      return;
    }
    const typedDefinition = definition;
    let registries = extensionRegistries.get(typedDefinition);
    if (registries === null || registries === void 0 ? void 0 : registries.has(registry2)) {
      return;
    }
    if (registries === void 0) {
      registries = /* @__PURE__ */ new WeakSet();
      extensionRegistries.set(typedDefinition, registries);
    }
    registries.add(registry2);
    for (const extension of extensions) {
      extension(definition);
    }
  }
  function getLateAttributeLookup(definition) {
    var _a3;
    return (_a3 = lateAttributeLookups.get(definition)) !== null && _a3 !== void 0 ? _a3 : null;
  }
  function resolveFASTElementTemplate(definition) {
    if (definition.template !== void 0) {
      templateResolutionErrors.delete(definition);
      return definition.template;
    }
    const pendingResolution = pendingTemplateResolutions.get(definition);
    if (pendingResolution) {
      return pendingResolution;
    }
    const templateResolver = templateResolvers.get(definition);
    if (!templateResolver) {
      return void 0;
    }
    templateResolutionErrors.delete(definition);
    let template2;
    try {
      template2 = templateResolver(definition);
    } catch (error) {
      templateResolutionErrors.set(definition, error);
      throw error;
    }
    if (isPromiseLike(template2)) {
      const resolution = Promise.resolve(template2).then((resolvedTemplate) => finalizeResolvedTemplate(definition, resolvedTemplate)).catch((error) => {
        pendingTemplateResolutions.delete(definition);
        templateResolutionErrors.set(definition, error);
        throw error;
      });
      pendingTemplateResolutions.set(definition, resolution);
      return resolution;
    }
    return finalizeResolvedTemplate(definition, template2);
  }
  function setFASTElementTemplateError(definition, error) {
    const typedDefinition = definition;
    if (error === void 0) {
      templateResolutionErrors.delete(typedDefinition);
      return;
    }
    templateResolutionErrors.set(typedDefinition, error);
  }
  var FASTElementDefinition = class _FASTElementDefinition {
    /**
     * Indicates if this element has been defined in at least one registry.
     */
    get isDefined() {
      return this.platformDefined;
    }
    constructor(type, nameOrConfig = type.definition) {
      var _a3;
      this.platformDefined = false;
      if (isString(nameOrConfig)) {
        nameOrConfig = { name: nameOrConfig };
      }
      this.type = type;
      this.name = nameOrConfig.name;
      this.registry = (_a3 = nameOrConfig.registry) !== null && _a3 !== void 0 ? _a3 : customElements;
      if (isFASTElementTemplateResolver(nameOrConfig.template)) {
        templateResolvers.set(this, nameOrConfig.template);
      } else {
        this.template = nameOrConfig.template;
      }
      const proto = type.prototype;
      const attributes = AttributeDefinition.collect(type, nameOrConfig.attributes);
      const observedAttributes = new Array(attributes.length);
      const propertyLookup = {};
      const attributeLookup = {};
      for (let i = 0, ii = attributes.length; i < ii; ++i) {
        const current = attributes[i];
        observedAttributes[i] = current.attribute;
        propertyLookup[current.name] = current;
        attributeLookup[current.attribute] = current;
        Observable.defineProperty(proto, current);
      }
      Reflect.defineProperty(type, "observedAttributes", {
        value: observedAttributes,
        enumerable: true
      });
      this.attributes = attributes;
      this.propertyLookup = propertyLookup;
      this.attributeLookup = attributeLookup;
      this.shadowOptions = nameOrConfig.shadowOptions === void 0 ? defaultShadowOptions : nameOrConfig.shadowOptions === null ? void 0 : Object.assign(Object.assign({}, defaultShadowOptions), nameOrConfig.shadowOptions);
      this.elementOptions = nameOrConfig.elementOptions === void 0 ? defaultElementOptions : Object.assign(Object.assign({}, defaultElementOptions), nameOrConfig.elementOptions);
      this.styles = ElementStyles.normalize(nameOrConfig.styles);
      this.schema = nameOrConfig.schema;
      fastElementRegistry.register(this);
    }
    /**
     * Defines a custom element based on this definition.
     * @param registry - The element registry to define the element in.
     * @param extensions - An optional array of extension callbacks to invoke
     * with this definition before platform registration.
     * @remarks
     * This operation is idempotent per registry.
     */
    define(registry2 = this.registry, extensions) {
      const type = this.type;
      if (!registry2.get(this.name)) {
        applyFASTElementExtensions(this, registry2, extensions);
        if (this.template === void 0 && templateResolvers.has(this)) {
          void Promise.resolve().then(() => resolveFASTElementTemplate(this)).then((template2) => {
            if (template2 !== void 0 && !registry2.get(this.name)) {
              const wasDefined2 = this.platformDefined;
              this.platformDefined = true;
              ElementRegistration.define(this.name, type, this.elementOptions, registry2, wasDefined2);
            }
          }).catch((error) => {
            setFASTElementTemplateError(this, error);
            Observable.notify(this, "template");
          });
          return this;
        }
        const wasDefined = this.platformDefined;
        this.platformDefined = true;
        ElementRegistration.define(this.name, type, this.elementOptions, registry2, wasDefined);
      }
      return this;
    }
    /**
     * Creates an instance of FASTElementDefinition.
     * @param type - The type this definition is being created for.
     * @param nameOrDef - The name of the element to define or a config object
     * that describes the element to define.
     */
    static compose(type, nameOrDef) {
      const definition = fastElementBaseTypes.has(type) || fastElementRegistry.getByType(type) ? new _FASTElementDefinition(class extends type {
      }, nameOrDef) : new _FASTElementDefinition(type, nameOrDef);
      return Promise.resolve(definition);
    }
    /**
     * Registers a FASTElement base type.
     * @param type - The type to register as a base type.
     * @internal
     */
    static registerBaseType(type) {
      fastElementBaseTypes.add(type);
    }
  };
  FASTElementDefinition.getByType = fastElementRegistry.getByType;
  FASTElementDefinition.getForInstance = fastElementRegistry.getForInstance;
  Observable.defineProperty(FASTElementDefinition.prototype, "template");

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/components/element-controller.js
  var defaultEventOptions = {
    bubbles: true,
    composed: true,
    cancelable: true
  };
  var isConnectedPropertyName = "isConnected";
  var shadowRoots = /* @__PURE__ */ new WeakMap();
  var lateAttributeObserver = Symbol("fast-late-attribute-observer");
  function getShadowRoot(element) {
    var _a3, _b2;
    return (_b2 = (_a3 = element.shadowRoot) !== null && _a3 !== void 0 ? _a3 : shadowRoots.get(element)) !== null && _b2 !== void 0 ? _b2 : null;
  }
  var elementControllerStrategy;
  var Stages;
  (function(Stages2) {
    Stages2[Stages2["connecting"] = 0] = "connecting";
    Stages2[Stages2["connected"] = 1] = "connected";
    Stages2[Stages2["disconnecting"] = 2] = "disconnecting";
    Stages2[Stages2["disconnected"] = 3] = "disconnected";
  })(Stages || (Stages = {}));
  var ElementController = class _ElementController {
    /**
     * Indicates whether or not the custom element has been
     * connected to the document.
     */
    get isConnected() {
      Observable.track(this, isConnectedPropertyName);
      return this.stage === Stages.connected;
    }
    /**
     * The context the expression is evaluated against.
     */
    get context() {
      var _a3;
      var _b2;
      return (_b2 = (_a3 = this.view) === null || _a3 === void 0 ? void 0 : _a3.context) !== null && _b2 !== void 0 ? _b2 : ExecutionContext.default;
    }
    /**
     * Indicates whether the controller is bound.
     */
    get isBound() {
      var _a3;
      var _b2;
      return (_b2 = (_a3 = this.view) === null || _a3 === void 0 ? void 0 : _a3.isBound) !== null && _b2 !== void 0 ? _b2 : false;
    }
    /**
     * Indicates how the source's lifetime relates to the controller's lifetime.
     */
    get sourceLifetime() {
      var _a3;
      return (_a3 = this.view) === null || _a3 === void 0 ? void 0 : _a3.sourceLifetime;
    }
    /**
     * Gets/sets the template used to render the component.
     * @remarks
     * This value can only be accurately read after connect but can be set at any time.
     */
    get template() {
      var _a3;
      if (this._template === null) {
        const definition = this.definition;
        if (this.source.resolveTemplate) {
          this._template = this.source.resolveTemplate();
        } else if (definition.template) {
          this._template = (_a3 = definition.template) !== null && _a3 !== void 0 ? _a3 : null;
        }
      }
      return this._template;
    }
    set template(value) {
      if (this._template === value) {
        return;
      }
      this._template = value;
      if (!this.needsInitialization) {
        this.renderTemplate(value);
      }
    }
    /**
     * The shadow root options for the component.
     */
    get shadowOptions() {
      return this._shadowRootOptions;
    }
    set shadowOptions(value) {
      if (this._shadowRootOptions === void 0 && value !== void 0) {
        this._shadowRootOptions = value;
        let shadowRoot = this.source.shadowRoot;
        if (shadowRoot) {
          this.hasExistingShadowRoot = true;
        } else {
          shadowRoot = this.source.attachShadow(value);
          if (value.mode === "closed") {
            shadowRoots.set(this.source, shadowRoot);
          }
        }
      }
    }
    /**
     * The main set of styles used for the component, independent
     * of any dynamically added styles.
     */
    get mainStyles() {
      var _a3;
      if (this._mainStyles === null) {
        const definition = this.definition;
        if (this.source.resolveStyles) {
          this._mainStyles = this.source.resolveStyles();
        } else if (definition.styles) {
          this._mainStyles = (_a3 = definition.styles) !== null && _a3 !== void 0 ? _a3 : null;
        }
      }
      return this._mainStyles;
    }
    set mainStyles(value) {
      if (this._mainStyles === value) {
        return;
      }
      if (this._mainStyles !== null) {
        this.removeStyles(this._mainStyles);
      }
      this._mainStyles = value;
      if (!this.needsInitialization) {
        this.addStyles(value);
      }
    }
    /**
     * Creates a Controller to control the specified element.
     * @param element - The element to be controlled by this controller.
     * @param definition - The element definition metadata that instructs this
     * controller in how to handle rendering and other platform integrations.
     * @internal
     */
    constructor(element, definition) {
      this.boundObservables = null;
      this.needsInitialization = true;
      this.hasExistingShadowRoot = false;
      this.isPrerendered = new Promise((resolve) => {
        this._resolvePrerendered = resolve;
      });
      this.isHydrated = new Promise((resolve) => {
        this._resolveHydrated = resolve;
      });
      this._template = null;
      this.stage = Stages.disconnected;
      this.guardBehaviorConnection = false;
      this.behaviors = null;
      this.behaviorsConnected = false;
      this._mainStyles = null;
      this.$fastController = this;
      this.view = null;
      this._notifier = new PropertyChangeNotifier(element);
      this.source = element;
      this.definition = definition;
      this.shadowOptions = definition.shadowOptions;
      const prototype = Reflect.getPrototypeOf(element);
      const accessors = prototype === null ? [] : Observable.getAccessors(prototype);
      if (accessors.length > 0) {
        const boundObservables = this.boundObservables = /* @__PURE__ */ Object.create(null);
        for (let i = 0, ii = accessors.length; i < ii; ++i) {
          const propertyName = accessors[i].name;
          const value = element[propertyName];
          if (value !== void 0) {
            delete element[propertyName];
            boundObservables[propertyName] = value;
          }
        }
        if (Object.keys(boundObservables).length === 0) {
          this.boundObservables = null;
        }
      }
      this.captureBoundObservables();
    }
    /**
     * The subject that subscribers will receive notifications for.
     */
    get subject() {
      return this._notifier.subject;
    }
    /**
     * Notifies all subscribers of a property change.
     * @param args - The property name that changed.
     */
    notify(args) {
      this._notifier.notify(args);
    }
    /**
     * Subscribes to notification of changes in the element's state.
     * @param subscriber - The object that is subscribing for change notification.
     * @param propertyToWatch - The name of the property to watch for changes.
     */
    subscribe(subscriber, propertyToWatch) {
      this._notifier.subscribe(subscriber, propertyToWatch);
    }
    /**
     * Unsubscribes from notification of changes in the element's state.
     * @param subscriber - The object that is unsubscribing from change notification.
     * @param propertyToUnwatch - The name of the property to unsubscribe from.
     */
    unsubscribe(subscriber, propertyToUnwatch) {
      this._notifier.unsubscribe(subscriber, propertyToUnwatch);
    }
    /**
     * Registers an unbind handler with the controller.
     * @param behavior - An object to call when the controller unbinds.
     */
    onUnbind(behavior) {
      var _a3;
      (_a3 = this.view) === null || _a3 === void 0 ? void 0 : _a3.onUnbind(behavior);
    }
    /**
     * Adds the behavior to the component.
     * @param behavior - The behavior to add.
     */
    addBehavior(behavior) {
      var _a3, _b2;
      const targetBehaviors = (_a3 = this.behaviors) !== null && _a3 !== void 0 ? _a3 : this.behaviors = /* @__PURE__ */ new Map();
      const count = (_b2 = targetBehaviors.get(behavior)) !== null && _b2 !== void 0 ? _b2 : 0;
      if (count === 0) {
        targetBehaviors.set(behavior, 1);
        behavior.addedCallback && behavior.addedCallback(this);
        if (behavior.connectedCallback && !this.guardBehaviorConnection && (this.stage === Stages.connected || this.stage === Stages.connecting)) {
          behavior.connectedCallback(this);
        }
      } else {
        targetBehaviors.set(behavior, count + 1);
      }
    }
    /**
     * Removes the behavior from the component.
     * @param behavior - The behavior to remove.
     * @param force - Forces removal even if this behavior was added more than once.
     */
    removeBehavior(behavior, force = false) {
      const targetBehaviors = this.behaviors;
      if (targetBehaviors === null) {
        return;
      }
      const count = targetBehaviors.get(behavior);
      if (count === void 0) {
        return;
      }
      if (count === 1 || force) {
        targetBehaviors.delete(behavior);
        if (behavior.disconnectedCallback && this.stage !== Stages.disconnected) {
          behavior.disconnectedCallback(this);
        }
        behavior.removedCallback && behavior.removedCallback(this);
      } else {
        targetBehaviors.set(behavior, count - 1);
      }
    }
    /**
     * Adds styles to this element. Providing an HTMLStyleElement will attach the element instance to the shadowRoot.
     * @param styles - The styles to add.
     */
    addStyles(styles) {
      var _a3;
      if (!styles) {
        return;
      }
      const source = this.source;
      if (styles instanceof HTMLElement) {
        const target = (_a3 = getShadowRoot(source)) !== null && _a3 !== void 0 ? _a3 : this.source;
        target.append(styles);
      } else if (!styles.isAttachedTo(source)) {
        styles.addStylesTo(source);
      }
    }
    /**
     * Removes styles from this element. Providing an HTMLStyleElement will detach the element instance from the shadowRoot.
     * @param styles - the styles to remove.
     */
    removeStyles(styles) {
      var _a3;
      if (!styles) {
        return;
      }
      const source = this.source;
      if (styles instanceof HTMLElement) {
        const target = (_a3 = getShadowRoot(source)) !== null && _a3 !== void 0 ? _a3 : source;
        target.removeChild(styles);
      } else if (styles.isAttachedTo(source)) {
        styles.removeStylesFrom(source);
      }
    }
    /**
     * Runs connected lifecycle behavior on the associated element.
     */
    connect() {
      if (this.stage !== Stages.disconnected) {
        return;
      }
      this.stage = Stages.connecting;
      this.captureBoundObservables();
      this.syncLateAttributes();
      this.observeLateAttributes();
      this.bindObservables();
      this.connectBehaviors();
      if (this.needsInitialization) {
        this.renderTemplate(this.template);
        this.addStyles(this.mainStyles);
        this.needsInitialization = false;
      } else if (this.view !== null) {
        this.view.bind(this.source);
      }
      this.stage = Stages.connected;
      Observable.notify(this, isConnectedPropertyName);
    }
    /**
     * Binds any observables that were set before upgrade.
     */
    bindObservables() {
      if (this.boundObservables !== null) {
        const element = this.source;
        const boundObservables = this.boundObservables;
        const propertyNames = Object.keys(boundObservables);
        for (let i = 0, ii = propertyNames.length; i < ii; ++i) {
          const propertyName = propertyNames[i];
          element[propertyName] = boundObservables[propertyName];
        }
        this.boundObservables = null;
      }
    }
    /**
     * Captures public own-properties that shadow observable accessors on the
     * prototype so they can be rebound through the accessor before rendering.
     */
    captureBoundObservables() {
      const element = this.source;
      const propertyNames = Object.getOwnPropertyNames(element);
      const hasPrototypeAccessor = (propertyName) => {
        let currentTarget = Reflect.getPrototypeOf(element);
        while (currentTarget !== null) {
          const descriptor = Reflect.getOwnPropertyDescriptor(currentTarget, propertyName);
          if ((descriptor === null || descriptor === void 0 ? void 0 : descriptor.get) || (descriptor === null || descriptor === void 0 ? void 0 : descriptor.set)) {
            return true;
          }
          currentTarget = Reflect.getPrototypeOf(currentTarget);
        }
        return false;
      };
      let boundObservables = this.boundObservables;
      for (let i = 0, ii = propertyNames.length; i < ii; ++i) {
        const ownPropertyName = propertyNames[i];
        const propertyName = ownPropertyName;
        if (!hasPrototypeAccessor(propertyName)) {
          continue;
        }
        const value = element[propertyName];
        if (value === void 0) {
          delete element[propertyName];
          continue;
        }
        delete element[propertyName];
        (boundObservables !== null && boundObservables !== void 0 ? boundObservables : boundObservables = this.boundObservables = /* @__PURE__ */ Object.create(null))[propertyName] = value;
      }
    }
    /**
     * Synchronizes late-defined attribute-map attributes from the live DOM to the
     * associated property values before the initial render occurs.
     */
    syncLateAttributes() {
      const lateAttributes = getLateAttributeLookup(this.definition);
      if (lateAttributes === null) {
        return;
      }
      for (const attributeName of Object.keys(lateAttributes)) {
        if (!this.source.hasAttribute(attributeName)) {
          continue;
        }
        this.onAttributeChangedCallback(attributeName, null, this.source.getAttribute(attributeName));
      }
    }
    /**
     * Observes late-defined attribute-map attributes that the platform does not
     * surface through attributeChangedCallback because they were added after
     * customElements.define() completed.
     */
    observeLateAttributes() {
      const lateAttributes = getLateAttributeLookup(this.definition);
      if (lateAttributes === null) {
        return;
      }
      const element = this.source;
      if (element[lateAttributeObserver] !== void 0) {
        return;
      }
      element[lateAttributeObserver] = new MutationObserver((records) => {
        const controller = element.$fastController;
        const lateAttributes2 = getLateAttributeLookup(controller.definition);
        if (lateAttributes2 === null) {
          return;
        }
        for (let i = 0, ii = records.length; i < ii; ++i) {
          const attributeName = records[i].attributeName;
          if (attributeName === null || lateAttributes2[attributeName] === void 0) {
            continue;
          }
          controller.onAttributeChangedCallback(attributeName, null, element.getAttribute(attributeName));
        }
      });
      element[lateAttributeObserver].observe(element, {
        attributes: true,
        attributeFilter: Object.keys(lateAttributes)
      });
    }
    /**
     * Connects any existing behaviors on the associated element.
     */
    connectBehaviors() {
      if (this.behaviorsConnected === false) {
        const behaviors = this.behaviors;
        if (behaviors !== null) {
          this.guardBehaviorConnection = true;
          for (const key of behaviors.keys()) {
            key.connectedCallback && key.connectedCallback(this);
          }
          this.guardBehaviorConnection = false;
        }
        this.behaviorsConnected = true;
      }
    }
    /**
     * Disconnects any behaviors on the associated element.
     */
    disconnectBehaviors() {
      if (this.behaviorsConnected === true) {
        const behaviors = this.behaviors;
        if (behaviors !== null) {
          for (const key of behaviors.keys()) {
            key.disconnectedCallback && key.disconnectedCallback(this);
          }
        }
        this.behaviorsConnected = false;
      }
    }
    /**
     * Runs disconnected lifecycle behavior on the associated element.
     */
    disconnect() {
      if (this.stage !== Stages.connected) {
        return;
      }
      this.stage = Stages.disconnecting;
      Observable.notify(this, isConnectedPropertyName);
      if (this.view !== null) {
        this.view.unbind();
      }
      this.disconnectBehaviors();
      this.stage = Stages.disconnected;
    }
    /**
     * Runs the attribute changed callback for the associated element.
     * @param name - The name of the attribute that changed.
     * @param oldValue - The previous value of the attribute.
     * @param newValue - The new value of the attribute.
     */
    onAttributeChangedCallback(name, oldValue, newValue) {
      const attrDef = this.definition.attributeLookup[name];
      if (attrDef !== void 0) {
        attrDef.onAttributeChangedCallback(this.source, newValue);
      }
    }
    /**
     * Emits a custom HTML event.
     * @param type - The type name of the event.
     * @param detail - The event detail object to send with the event.
     * @param options - The event options. By default bubbles and composed.
     * @remarks
     * Only emits events if connected.
     */
    emit(type, detail, options) {
      if (this.stage === Stages.connected) {
        return this.source.dispatchEvent(new CustomEvent(type, Object.assign(Object.assign({ detail }, defaultEventOptions), options)));
      }
      return false;
    }
    /**
     * Renders the provided template to the element.
     *
     * @param template - The template to render.
     * @remarks
     * If `null` is provided, any existing view will be removed.
     */
    renderTemplate(template2) {
      var _a3;
      const element = this.source;
      const host = (_a3 = getShadowRoot(element)) !== null && _a3 !== void 0 ? _a3 : element;
      if (this.view !== null) {
        this.view.dispose();
        this.view = null;
      } else if (!this.needsInitialization || this.hasExistingShadowRoot) {
        if (!this.hasExistingShadowRoot || !this.needsInitialization) {
          for (let child = host.firstChild; child !== null; child = host.firstChild) {
            host.removeChild(child);
          }
        }
      }
      if (template2) {
        const hasPrerenderedContent = this.hasExistingShadowRoot && this.needsInitialization;
        let didHydrate = false;
        if (hasPrerenderedContent && _ElementController.hydrationHook) {
          didHydrate = _ElementController.hydrationHook(this, template2, element, host);
        }
        if (!didHydrate) {
          this.renderClientSide(template2, element, host);
        }
        this._resolvePrerendered(hasPrerenderedContent);
        this._resolveHydrated(didHydrate);
      } else if (this.needsInitialization) {
        this._resolvePrerendered(false);
        this._resolveHydrated(false);
      }
    }
    /**
     * Standard client-side render: clears any stale content, clones the
     * compiled fragment, binds, and appends to the host.
     */
    renderClientSide(template2, element, host) {
      if (this.hasExistingShadowRoot) {
        for (let child = host.firstChild; child !== null; child = host.firstChild) {
          host.removeChild(child);
        }
        this.hasExistingShadowRoot = false;
      }
      this.view = template2.render(element, host, element);
      this.view.sourceLifetime = SourceLifetime.coupled;
    }
    /**
     * Locates or creates a controller for the specified element.
     * @param element - The element to return the controller for.
     * @param override - Reset the controller even if one has been defined.
     * @remarks
     * The specified element must have a {@link FASTElementDefinition}
     * registered either through the use of the {@link customElement}
     * decorator or a call to `FASTElement.define`.
     */
    static forCustomElement(element, override = false) {
      const controller = element.$fastController;
      if (controller !== void 0 && !override) {
        return controller;
      }
      const definition = FASTElementDefinition.getForInstance(element);
      if (definition === void 0) {
        throw FAST.error(Message.missingElementDefinition);
      }
      if (definition.template === void 0 && trackFASTElementInstance(definition, element)) {
        const notifier = Observable.getNotifier(definition);
        const subscriber = {
          handleChange: () => {
            notifier.unsubscribe(subscriber, "template");
            trackedFASTElementInstances(definition, (tracked) => {
              const trackedElement = tracked;
              _ElementController.forCustomElement(trackedElement, true);
              if (trackedElement.isConnected) {
                trackedElement.$fastController.connect();
              }
            });
          }
        };
        notifier.subscribe(subscriber, "template");
      }
      return element.$fastController = new elementControllerStrategy(element, definition);
    }
    /**
     * Sets the strategy that ElementController.forCustomElement uses to construct
     * ElementController instances for an element.
     * @param strategy - The strategy to use.
     */
    static setStrategy(strategy) {
      elementControllerStrategy = strategy;
    }
    /**
     * Installs the hydration hook. Called by enableHydration().
     * @internal
     */
    static installHydrationHook(hook) {
      _ElementController.hydrationHook = hook;
    }
  };
  ElementController.hydrationHook = null;
  makeSerializationNoop(ElementController);
  ElementController.setStrategy(ElementController);
  function normalizeStyleTarget(target) {
    var _a3;
    if ("adoptedStyleSheets" in target) {
      return target;
    } else {
      return (_a3 = getShadowRoot(target)) !== null && _a3 !== void 0 ? _a3 : target.getRootNode();
    }
  }
  var AdoptedStyleSheetsStrategy = class _AdoptedStyleSheetsStrategy {
    constructor(styles) {
      const styleSheetCache = _AdoptedStyleSheetsStrategy.styleSheetCache;
      this.sheets = styles.map((x) => {
        if (x instanceof CSSStyleSheet) {
          return x;
        }
        let sheet = styleSheetCache.get(x);
        if (sheet === void 0) {
          sheet = new CSSStyleSheet();
          sheet.replaceSync(x);
          styleSheetCache.set(x, sheet);
        }
        return sheet;
      });
    }
    addStylesTo(target) {
      addAdoptedStyleSheets(normalizeStyleTarget(target), this.sheets);
    }
    removeStylesFrom(target) {
      removeAdoptedStyleSheets(normalizeStyleTarget(target), this.sheets);
    }
  };
  AdoptedStyleSheetsStrategy.styleSheetCache = /* @__PURE__ */ new Map();
  var id = 0;
  var nextStyleId = () => `fast-${++id}`;
  function usableStyleTarget(target) {
    return target === document ? document.body : target;
  }
  var StyleElementStrategy = class {
    constructor(styles) {
      this.styles = styles;
      this.styleClass = nextStyleId();
    }
    addStylesTo(target) {
      target = usableStyleTarget(normalizeStyleTarget(target));
      const styles = this.styles;
      const styleClass = this.styleClass;
      for (let i = 0; i < styles.length; i++) {
        const element = document.createElement("style");
        element.innerHTML = styles[i];
        element.className = styleClass;
        target.append(element);
      }
    }
    removeStylesFrom(target) {
      target = usableStyleTarget(normalizeStyleTarget(target));
      const styles = target.querySelectorAll(`.${this.styleClass}`);
      for (let i = 0, ii = styles.length; i < ii; ++i) {
        target.removeChild(styles[i]);
      }
    }
  };
  var addAdoptedStyleSheets = (target, sheets) => {
    target.adoptedStyleSheets = [...target.adoptedStyleSheets, ...sheets];
  };
  var removeAdoptedStyleSheets = (target, sheets) => {
    target.adoptedStyleSheets = target.adoptedStyleSheets.filter((x) => sheets.indexOf(x) === -1);
  };
  if (ElementStyles.supportsAdoptedStyleSheets) {
    try {
      document.adoptedStyleSheets.push();
      document.adoptedStyleSheets.splice();
      addAdoptedStyleSheets = (target, sheets) => {
        target.adoptedStyleSheets.push(...sheets);
      };
      removeAdoptedStyleSheets = (target, sheets) => {
        for (const sheet of sheets) {
          const index = target.adoptedStyleSheets.indexOf(sheet);
          if (index !== -1) {
            target.adoptedStyleSheets.splice(index, 1);
          }
        }
      };
    } catch (_e) {
    }
    ElementStyles.setDefaultStrategy(AdoptedStyleSheetsStrategy);
  } else {
    ElementStyles.setDefaultStrategy(StyleElementStrategy);
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/components/fast-element.js
  function createFASTElement(BaseType) {
    const type = class extends BaseType {
      constructor() {
        super();
        ElementController.forCustomElement(this);
      }
      $emit(type2, detail, options) {
        return this.$fastController.emit(type2, detail, options);
      }
      connectedCallback() {
        this.$fastController.connect();
      }
      disconnectedCallback() {
        this.$fastController.disconnect();
      }
      attributeChangedCallback(name, oldValue, newValue) {
        this.$fastController.onAttributeChangedCallback(name, oldValue, newValue);
      }
    };
    FASTElementDefinition.registerBaseType(type);
    return type;
  }
  function isPromiseLike2(value) {
    return typeof (value === null || value === void 0 ? void 0 : value.then) === "function";
  }
  function define(type, nameOrDef, extensions) {
    if (Array.isArray(nameOrDef)) {
      extensions = nameOrDef;
      nameOrDef = void 0;
    }
    const composePromise = isFunction(type) ? FASTElementDefinition.compose(type, nameOrDef) : FASTElementDefinition.compose(this, type);
    return composePromise.then((def) => {
      applyFASTElementExtensions(def, def.registry, extensions);
      const template2 = resolveFASTElementTemplate(def);
      if (isPromiseLike2(template2)) {
        return template2.then(() => def.define().type);
      }
      return def.define().type;
    });
  }
  function from(BaseType) {
    return createFASTElement(BaseType);
  }
  var FASTElement = Object.assign(createFASTElement(HTMLElement), {
    /**
     * Creates a new FASTElement base class inherited from the
     * provided base type.
     * @param BaseType - The base element type to inherit from.
     */
    from,
    /**
     * Defines a platform custom element based on the provided type and definition.
     * @param type - The custom element type to define.
     * @param nameOrDef - The name of the element to define or a definition object
     * that describes the element to define.
     */
    define
  });

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/templating/markup.js
  var marker = `fast-${Math.random().toString(36).substring(2, 8)}`;
  var interpolationStart = `${marker}{`;
  var interpolationEnd = `}${marker}`;
  var interpolationEndLength = interpolationEnd.length;
  var id2 = 0;
  var nextId = () => `${marker}-${++id2}`;
  var Markup = Object.freeze({
    /**
     * Creates a placeholder string suitable for marking out a location *within*
     * an attribute value or HTML content.
     * @param index - The directive index to create the placeholder for.
     * @remarks
     * Used internally by binding directives.
     */
    interpolation: (id3) => `${interpolationStart}${id3}${interpolationEnd}`,
    /**
     * Creates a placeholder that manifests itself as an attribute on an
     * element.
     * @param attributeName - The name of the custom attribute.
     * @param index - The directive index to create the placeholder for.
     * @remarks
     * Used internally by attribute directives such as `ref`, `slotted`, and `children`.
     */
    attribute: (id3) => `${nextId()}="${interpolationStart}${id3}${interpolationEnd}"`,
    /**
     * Creates a placeholder that manifests itself as a marker within the DOM structure.
     * @param index - The directive index to create the placeholder for.
     * @remarks
     * Used internally by structural directives such as `repeat`.
     */
    comment: (id3) => `<!--${interpolationStart}${id3}${interpolationEnd}-->`
  });
  var Parser = Object.freeze({
    /**
     * Parses text content or HTML attribute content, separating out the static strings
     * from the directives.
     * @param value - The content or attribute string to parse.
     * @param factories - A list of directives to search for in the string.
     * @returns A heterogeneous array of static strings interspersed with
     * directives or null if no directives are found in the string.
     */
    parse(value, factories) {
      const parts = value.split(interpolationStart);
      if (parts.length === 1) {
        return null;
      }
      const result = [];
      for (let i = 0, ii = parts.length; i < ii; ++i) {
        const current = parts[i];
        const index = current.indexOf(interpolationEnd);
        let literal;
        if (index === -1) {
          literal = current;
        } else {
          const factoryId = current.substring(0, index);
          result.push(factories[factoryId]);
          literal = current.substring(index + interpolationEndLength);
        }
        if (literal !== "") {
          result.push(literal);
        }
      }
      return result;
    }
  });

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/templating/html-directive.js
  var registry = createTypeRegistry();
  var HTMLDirective = Object.freeze({
    /**
     * Gets the directive definition associated with the instance.
     * @param instance - The directive instance to retrieve the definition for.
     */
    getForInstance: registry.getForInstance,
    /**
     * Gets the directive definition associated with the specified type.
     * @param type - The directive type to retrieve the definition for.
     */
    getByType: registry.getByType,
    /**
     * Defines an HTMLDirective based on the options.
     * @param type - The type to define as a directive.
     * @param options - Options that specify the directive's application.
     */
    define(type, options) {
      options = options || {};
      options.type = type;
      registry.register(options);
      return type;
    },
    /**
     * Determines the DOM aspect type for a directive based on attribute name prefix.
     * The prefix convention maps to aspect types as follows:
     *   - No prefix (e.g. "class")  → DOMAspect.attribute
     *   - ":" prefix (e.g. ":value") → DOMAspect.property (":classList" → DOMAspect.tokenList)
     *   - "?" prefix (e.g. "?disabled") → DOMAspect.booleanAttribute
     *   - `@` prefix (e.g. `@click`) → DOMAspect.event
     *   - Falsy or absent value → DOMAspect.content (see remarks)
     * @param directive - The directive to assign the aspect to.
     * @param value - The value to base the aspect determination on.
     * @remarks
     * If a falsy value is provided, then the content aspect will be assigned.
     */
    assignAspect(directive, value) {
      if (!value) {
        directive.aspectType = DOMAspect.content;
        return;
      }
      directive.sourceAspect = value;
      switch (value[0]) {
        case ":":
          directive.targetAspect = value.substring(1);
          directive.aspectType = directive.targetAspect === "classList" ? DOMAspect.tokenList : DOMAspect.property;
          break;
        case "?":
          directive.targetAspect = value.substring(1);
          directive.aspectType = DOMAspect.booleanAttribute;
          break;
        case "@":
          directive.targetAspect = value.substring(1);
          directive.aspectType = DOMAspect.event;
          break;
        default:
          directive.targetAspect = value;
          directive.aspectType = DOMAspect.attribute;
          break;
      }
    }
  });
  var StatelessAttachedAttributeDirective = class {
    /**
     * Creates an instance of RefDirective.
     * @param options - The options to use in configuring the directive.
     */
    constructor(options) {
      this.options = options;
    }
    /**
     * Creates a placeholder string based on the directive's index within the template.
     * @param index - The index of the directive within the template.
     * @remarks
     * Creates a custom attribute placeholder.
     */
    createHTML(add) {
      return Markup.attribute(add(this));
    }
    /**
     * Creates a behavior.
     * @param targets - The targets available for behaviors to be attached to.
     */
    createBehavior() {
      return this;
    }
  };
  makeSerializationNoop(StatelessAttachedAttributeDirective);

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/hydration/markers.js
  var hydrationMarkersBrand = Symbol();
  var markerStrategies = /* @__PURE__ */ new WeakMap();
  function createHydrationMarkers(implementation) {
    const markers = Object.freeze(Object.assign(Object.assign({}, implementation), { [hydrationMarkersBrand]: true }));
    markerStrategies.set(markers, markers);
    return markers;
  }
  function isComment(node) {
    return node.nodeType === Node.COMMENT_NODE;
  }
  function parseAttributeBindingCount(node) {
    const attr2 = node.getAttribute("data-fe");
    if (attr2 === null) {
      return null;
    }
    const trimmed = attr2.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw FAST.error(Message.invalidHydrationAttributeMarker, {
        value: attr2
      });
    }
    const count = parseInt(trimmed, 10);
    if (count < 1) {
      throw FAST.error(Message.invalidHydrationAttributeMarker, {
        value: attr2
      });
    }
    return count;
  }
  var HydrationMarkup = createHydrationMarkers({
    attributeMarkerName: "data-fe",
    contentBindingStartMarker() {
      return "fe:b";
    },
    contentBindingEndMarker() {
      return "fe:/b";
    },
    repeatStartMarker() {
      return "fe:r";
    },
    repeatEndMarker() {
      return "fe:/r";
    },
    elementBoundaryStartMarker() {
      return "fe:e";
    },
    elementBoundaryEndMarker() {
      return "fe:/e";
    },
    parseAttributeBindingCount,
    resolveAttributeBindings(node, factoryPointer, hydrationIndexOffset) {
      const count = parseAttributeBindingCount(node);
      if (count !== null) {
        const factoryIndices = Array.from({ length: count }, (_, index) => factoryPointer + index);
        return {
          factoryIndices,
          nextFactoryPointer: factoryPointer + count,
          cleanup: () => node.removeAttribute("data-fe")
        };
      }
      return null;
    },
    resolveContentBinding(data, factoryPointer, hydrationIndexOffset) {
      if (data === "fe:b") {
        return {
          factoryIndices: [factoryPointer],
          nextFactoryPointer: factoryPointer + 1
        };
      }
      return null;
    },
    isContentBindingStartMarker(data) {
      return data === "fe:b";
    },
    isContentBindingEndMarker(data) {
      return data === "fe:/b";
    },
    isRepeatViewStartMarker(data) {
      return data === "fe:r";
    },
    isRepeatViewEndMarker(data) {
      return data === "fe:/r";
    },
    isElementBoundaryStartMarker(node) {
      return isComment(node) && node.data === "fe:e";
    },
    isElementBoundaryEndMarker(node) {
      return isComment(node) && node.data === "fe:/e";
    }
  });
  var activeHydrationMarkers = markerStrategies.get(HydrationMarkup);
  function getHydrationMarkers() {
    return activeHydrationMarkers;
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/components/hydration.js
  var Hydratable = Symbol.for("fe-hydration");
  function isHydratable(value) {
    return value[Hydratable] === Hydratable;
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/hydration/messages.js
  var unknownHostName = "unknown";
  var expectedContentAfterStartMarker = "content following `<!--fe:b-->` content binding marker";
  var expectedContentEndMarker = "matching `<!--fe:/b-->` content binding close marker";
  var expectedElementBoundaryEndMarker = "matching `<!--fe:/e-->` element boundary close marker";
  function formatDefaultMismatchMessage(hostName, detail) {
    const suffix = detail ? `: ${detail}` : "";
    return `Hydration mismatch in <${hostName}>${suffix}. Install hydrationDebugger() from "@microsoft/fast-element/hydration.js" and pass it as enableHydration({ debugger: hydrationDebugger() }) for an "Expected / Received" report including the SSR HTML snippet.`;
  }
  function formatNoMoreAttributeBindings(factoryCount) {
    return `no more attribute bindings (template defines ${factoryCount})`;
  }
  function formatNoMoreContentBindings(factoryCount) {
    return `no more content bindings (template defines ${factoryCount})`;
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/hydration/diagnostics.js
  function formatMinimalMessage(hostName, detail) {
    const host = (hostName !== null && hostName !== void 0 ? hostName : unknownHostName).toLowerCase();
    return formatDefaultMismatchMessage(host, detail);
  }
  var defaultDiagnostic = {
    formatBindingMismatch(_factory, _firstChild, _lastChild, hostName) {
      return {
        message: formatMinimalMessage(hostName, void 0)
      };
    },
    formatStructuralError(_node, hostName, expectedDescription) {
      return {
        message: formatMinimalMessage(hostName, expectedDescription)
      };
    }
  };
  var activeDiagnostic = defaultDiagnostic;
  function getHydrationDiagnostic() {
    return activeDiagnostic;
  }
  function getHostName(node) {
    var _a3;
    if (!node) {
      return void 0;
    }
    const root = node.getRootNode();
    return (_a3 = root.host) === null || _a3 === void 0 ? void 0 : _a3.nodeName;
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/hydration/attribute-observation.js
  var _a;
  var _b;
  var define2 = (_a = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(customElements), "define")) === null || _a === void 0 ? void 0 : _a.value;
  var arrayIterator = (_b = Object.getOwnPropertyDescriptor(Array.prototype, Symbol.iterator)) === null || _b === void 0 ? void 0 : _b.value;
  var unobservedMarkers = /* @__PURE__ */ new WeakMap();
  function isHydrationMarkerUnobserved(element) {
    return unobservedMarkers.get(Object.getPrototypeOf(element)) === true;
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/hydration/traversal.js
  function isComment2(node) {
    return node.nodeType === 8;
  }
  function isText(node) {
    return node.nodeType === 3;
  }
  function getNodeLength(node) {
    return isComment2(node) || isText(node) ? node.data.length : node.childNodes.length;
  }
  var hydrationNodeMask = 133;
  function createRangeForNodes(first, last) {
    const range = document.createRange();
    range.setStart(first, 0);
    range.setEnd(last, getNodeLength(last));
    return range;
  }
  function createRangeHydrationTraversal(firstNode, lastNode, currentNode = firstNode) {
    const range = createRangeForNodes(firstNode, lastNode);
    let walker = range.startContainer === firstNode ? document.createTreeWalker(range.commonAncestorContainer, hydrationNodeMask) : null;
    let hasReachedLastNode = lastNode.contains(currentNode);
    let mutationMode = false;
    if (walker !== null) {
      walker.currentNode = currentNode;
    }
    function move(sibling) {
      if (walker === null || !mutationMode && sibling && walker.currentNode.contains(lastNode)) {
        return null;
      }
      const current = walker.currentNode;
      const candidate = sibling ? walker.nextSibling() : walker.nextNode();
      if (mutationMode || !hasReachedLastNode || lastNode.contains(candidate)) {
        if (candidate === lastNode) {
          hasReachedLastNode = true;
        }
        return candidate;
      }
      walker.currentNode = current;
      return null;
    }
    return [
      move,
      () => {
        if (walker !== null && !mutationMode && (range.startContainer !== firstNode || range.endContainer !== lastNode || range.endOffset !== getNodeLength(lastNode) || walker.currentNode !== firstNode && walker.currentNode !== lastNode && !range.intersectsNode(walker.currentNode))) {
          const current = walker.currentNode;
          walker = document.createTreeWalker(walker.root, walker.whatToShow, {
            acceptNode: (node) => range.comparePoint(node, 0) === 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
          });
          walker.currentNode = current;
          mutationMode = true;
        }
      }
    ];
  }
  function createHydrationTraversal(firstNode, lastNode) {
    const parent = firstNode.parentNode;
    if (parent === null || parent !== lastNode.parentNode || firstNode !== lastNode && !(firstNode.compareDocumentPosition(lastNode) & Node.DOCUMENT_POSITION_FOLLOWING)) {
      const [move2, update] = createRangeHydrationTraversal(firstNode, lastNode);
      return [move2, update, () => {
      }];
    }
    let current = firstNode;
    let rangeTraversal = null;
    function move(sibling = false) {
      if (rangeTraversal !== null) {
        return rangeTraversal[0](sibling);
      }
      if (sibling && current === lastNode) {
        return null;
      }
      let candidate = current;
      do {
        if (sibling) {
          if (candidate === lastNode) {
            return null;
          }
          candidate = candidate.nextSibling;
        } else {
          let ancestor = candidate;
          candidate = candidate.firstChild;
          while (candidate === null) {
            if (ancestor === lastNode) {
              return null;
            }
            candidate = ancestor.nextSibling;
            ancestor = ancestor.parentNode;
            if (ancestor === parent || ancestor === null) {
              break;
            }
          }
        }
      } while (candidate !== null && !(hydrationNodeMask & 1 << candidate.nodeType - 1));
      if (candidate !== null) {
        current = candidate;
      }
      return candidate;
    }
    return [
      move,
      () => rangeTraversal === null || rangeTraversal === void 0 ? void 0 : rangeTraversal[1](),
      () => {
        rangeTraversal !== null && rangeTraversal !== void 0 ? rangeTraversal : rangeTraversal = createRangeHydrationTraversal(firstNode, lastNode, current);
      }
    ];
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/hydration/target-builder.js
  var HydrationTargetElementError = class extends Error {
    constructor(message, factories, node, expected, received) {
      super(message);
      this.factories = factories;
      this.node = node;
      this.expected = expected;
      this.received = received;
    }
  };
  var removeAttribute = Element.prototype.removeAttribute;
  var getAttribute = Element.prototype.getAttribute;
  var hasAttribute = Element.prototype.hasAttribute;
  function hasNativeAttributeMethod(element, name, method) {
    let current = element;
    while (current !== null) {
      const descriptor = Object.getOwnPropertyDescriptor(current, name);
      if (descriptor !== void 0)
        return descriptor.value === method;
      current = Object.getPrototypeOf(current);
    }
    return false;
  }
  function canMutateOnAttributeRemoval(element, unobserved) {
    if (unobserved) {
      return hasAttribute.call(element, "is") || !hasNativeAttributeMethod(element, "removeAttribute", removeAttribute);
    }
    return element.localName.includes("-") || element.hasAttribute("is") || "attributeChangedCallback" in element || element.removeAttribute !== removeAttribute;
  }
  function throwHydrationError(node, factories, expected) {
    const result = getHydrationDiagnostic().formatStructuralError(node, getHostName(node), expected);
    throw new HydrationTargetElementError(result.message, factories, node, result.expected, result.received);
  }
  function buildViewBindingTargets(firstNode, lastNode, factories) {
    var _a3;
    const [move, update, prepareForMutation] = createHydrationTraversal(firstNode, lastNode);
    const targets = {};
    const boundaries = {};
    const markers = getHydrationMarkers();
    const nativeMarkers = markers === HydrationMarkup;
    if (markers !== HydrationMarkup) {
      prepareForMutation();
    }
    const hydrationIndexOffset = getHydrationIndexOffset(factories);
    let factoryPointer = hydrationIndexOffset;
    let node = firstNode;
    while (node !== null) {
      switch (node.nodeType) {
        case Node.ELEMENT_NODE: {
          const element = node;
          const nativeCustomElement = nativeMarkers && element.localName.includes("-");
          const unobserved = nativeCustomElement && isHydrationMarkerUnobserved(element);
          if (nativeCustomElement ? !hasNativeAttributeMethod(element, "getAttribute", getAttribute) : element.getAttribute !== getAttribute) {
            prepareForMutation();
          }
          if (nativeMarkers) {
            const count = HydrationMarkup.parseAttributeBindingCount(element);
            if (count !== null) {
              if (count > 4294967295) {
                HydrationMarkup.resolveAttributeBindings(element, factoryPointer, hydrationIndexOffset);
              }
              for (let i = 0; i < count; i++) {
                const factory = factories[factoryPointer++];
                if (!factory) {
                  throwHydrationError(node, factories, formatNoMoreAttributeBindings(factories.length));
                }
                targetFactory(factory, node, targets);
              }
              if (canMutateOnAttributeRemoval(element, unobserved)) {
                prepareForMutation();
              }
              element.removeAttribute("data-fe");
              update();
            }
            break;
          }
          const resolution = markers.resolveAttributeBindings(element, factoryPointer, hydrationIndexOffset);
          if (resolution !== null) {
            factoryPointer = resolution.nextFactoryPointer;
            for (const factoryIndex of resolution.factoryIndices) {
              const factory = factories[factoryIndex];
              if (!factory) {
                throwHydrationError(node, factories, formatNoMoreAttributeBindings(factories.length));
              }
              targetFactory(factory, node, targets);
            }
            if (canMutateOnAttributeRemoval(element, false)) {
              prepareForMutation();
            }
            (_a3 = resolution.cleanup) === null || _a3 === void 0 ? void 0 : _a3.call(resolution);
            update();
          }
          break;
        }
        case 8: {
          const data = node.data;
          if (nativeMarkers ? data === "fe:e" : markers.isElementBoundaryStartMarker(node)) {
            node.data = "";
            skipToElementBoundaryEnd(move, factories, node, markers, nativeMarkers);
          } else {
            let factoryIndex;
            if (nativeMarkers) {
              if (data !== "fe:b") {
                break;
              }
              factoryIndex = factoryPointer++;
            } else {
              const resolution = markers.resolveContentBinding(data, factoryPointer, hydrationIndexOffset);
              if (resolution === null) {
                break;
              }
              factoryPointer = resolution.nextFactoryPointer;
              factoryIndex = resolution.factoryIndices[0];
            }
            const factory = factories[factoryIndex];
            if (!factory) {
              throwHydrationError(node, factories, formatNoMoreContentBindings(factories.length));
            }
            targetContentBinding(node, move, factory, factories, targets, boundaries, markers, nativeMarkers);
          }
          break;
        }
      }
      node = move();
    }
    return { targets, boundaries };
  }
  function targetContentBinding(node, move, factory, factories, targets, boundaries, markers, nativeMarkers) {
    let current = move(true);
    node.data = "";
    if (current === null) {
      throwHydrationError(node, factories, expectedContentAfterStartMarker);
    }
    const first = current;
    let depth = 0;
    while (current !== null) {
      if (isComment2(current)) {
        if (nativeMarkers ? current.data === "fe:b" : markers.isContentBindingStartMarker(current.data)) {
          depth++;
        } else if (nativeMarkers ? current.data === "fe:/b" : markers.isContentBindingEndMarker(current.data)) {
          if (depth === 0)
            break;
          depth--;
        }
      }
      current = move(true);
    }
    if (current === null) {
      throwHydrationError(node, factories, expectedContentEndMarker);
    }
    current.data = "";
    if (current !== first && current.previousSibling !== null) {
      boundaries[factory.targetNodeId] = {
        first,
        last: current.previousSibling
      };
    }
    targetFactory(factory, current, targets);
  }
  function skipToElementBoundaryEnd(move, factories, startNode, markers, nativeMarkers) {
    let depth = 0;
    let current = move(true);
    while (current !== null) {
      if (isComment2(current)) {
        if (nativeMarkers ? current.data === "fe:e" : markers.isElementBoundaryStartMarker(current)) {
          current.data = "";
          depth++;
        } else if (nativeMarkers ? current.data === "fe:/e" : markers.isElementBoundaryEndMarker(current)) {
          current.data = "";
          if (depth-- === 0) {
            return;
          }
        }
      }
      current = move(true);
    }
    throwHydrationError(startNode, factories, expectedElementBoundaryEndMarker);
  }
  function getHydrationIndexOffset(factories) {
    let offset = 0;
    while (offset < factories.length && factories[offset].targetNodeId === "h") {
      offset++;
    }
    return offset;
  }
  function targetFactory(factory, node, targets) {
    const id3 = factory.targetNodeId;
    if (id3 === void 0) {
      throw new Error("Factory could not be target to the node");
    }
    targets[id3] = node;
  }

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/templating/view.js
  function removeNodeSequence(firstNode, lastNode) {
    const parent = firstNode.parentNode;
    let current = firstNode;
    let next2;
    while (current !== lastNode) {
      next2 = current.nextSibling;
      if (!next2) {
        throw new Error(`Unmatched first/last child inside "${lastNode.getRootNode().host.nodeName}".`);
      }
      parent.removeChild(current);
      current = next2;
    }
    parent.removeChild(lastNode);
  }
  var DefaultExecutionContext = class {
    constructor() {
      this.index = 0;
      this.length = 0;
    }
    /**
     * The current event within an event handler.
     */
    get event() {
      return ExecutionContext.getEvent();
    }
    /**
     * Indicates whether the current item within a repeat context
     * has an even index.
     */
    get isEven() {
      return this.index % 2 === 0;
    }
    /**
     * Indicates whether the current item within a repeat context
     * has an odd index.
     */
    get isOdd() {
      return this.index % 2 !== 0;
    }
    /**
     * Indicates whether the current item within a repeat context
     * is the first item in the collection.
     */
    get isFirst() {
      return this.index === 0;
    }
    /**
     * Indicates whether the current item within a repeat context
     * is somewhere in the middle of the collection.
     */
    get isInMiddle() {
      return !this.isFirst && !this.isLast;
    }
    /**
     * Indicates whether the current item within a repeat context
     * is the last item in the collection.
     */
    get isLast() {
      return this.index === this.length - 1;
    }
    /**
     * Returns the typed event detail of a custom event.
     */
    eventDetail() {
      return this.event.detail;
    }
    /**
     * Returns the typed event target of the event.
     */
    eventTarget() {
      return this.event.target;
    }
  };
  var HTMLView = class extends DefaultExecutionContext {
    /**
     * Constructs an instance of HTMLView.
     * @param fragment - The html fragment that contains the nodes for this view.
     * @param behaviors - The behaviors to be applied to this view.
     */
    constructor(fragment, factories, targets) {
      super();
      this.fragment = fragment;
      this.factories = factories;
      this.targets = targets;
      this.behaviors = null;
      this.unbindables = [];
      this.source = null;
      this.isBound = false;
      this.sourceLifetime = SourceLifetime.unknown;
      this._skipAttrUpdates = false;
      this.isPrerendered = Promise.resolve(false);
      this.isHydrated = Promise.resolve(false);
      this.context = this;
      this.firstChild = fragment.firstChild;
      this.lastChild = fragment.lastChild;
    }
    /**
     * Appends the view's DOM nodes to the referenced node.
     * @param node - The parent node to append the view's DOM nodes to.
     */
    appendTo(node) {
      node.appendChild(this.fragment);
    }
    /**
     * Inserts the view's DOM nodes before the referenced node.
     * @param node - The node to insert the view's DOM before.
     */
    insertBefore(node) {
      if (this.fragment.hasChildNodes()) {
        node.parentNode.insertBefore(this.fragment, node);
      } else {
        const end = this.lastChild;
        if (node.previousSibling === end)
          return;
        const parentNode = node.parentNode;
        let current = this.firstChild;
        let next2;
        while (current !== end) {
          next2 = current.nextSibling;
          parentNode.insertBefore(current, node);
          current = next2;
        }
        parentNode.insertBefore(end, node);
      }
    }
    /**
     * Removes the view's DOM nodes.
     * The nodes are not disposed and the view can later be re-inserted.
     */
    remove() {
      const fragment = this.fragment;
      const end = this.lastChild;
      let current = this.firstChild;
      let next2;
      while (current !== end) {
        next2 = current.nextSibling;
        fragment.appendChild(current);
        current = next2;
      }
      fragment.appendChild(end);
    }
    /**
     * Removes the view and unbinds its behaviors, disposing of DOM nodes afterward.
     * Once a view has been disposed, it cannot be inserted or bound again.
     */
    dispose() {
      removeNodeSequence(this.firstChild, this.lastChild);
      this.unbind();
    }
    onUnbind(behavior) {
      this.unbindables.push(behavior);
    }
    /**
     * Binds a view's behaviors to its binding source.
     *
     * On the first call, this iterates through all compiled factories, calling
     * createBehavior() on each to produce a ViewBehavior instance (e.g., an
     * HTMLBindingDirective), and then immediately binds it. This is where event
     * listeners are registered, expression observers are created, and initial
     * DOM values are set.
     *
     * On subsequent calls with a new source, existing behaviors are re-bound
     * to the new data source, which re-evaluates all binding expressions and
     * updates the DOM accordingly.
     *
     * @param source - The binding source for the view's binding behaviors.
     * @param context - The execution context to run the behaviors within.
     */
    bind(source, context = this) {
      if (this.source === source && this.context === context) {
        return;
      }
      let behaviors = this.behaviors;
      if (behaviors === null) {
        this.source = source;
        this.context = context;
        this.behaviors = behaviors = new Array(this.factories.length);
        const factories = this.factories;
        for (let i = 0, ii = factories.length; i < ii; ++i) {
          const behavior = factories[i].createBehavior();
          behavior.bind(this);
          behaviors[i] = behavior;
        }
      } else {
        if (this.source !== null) {
          this.evaluateUnbindables();
        }
        this.isBound = false;
        this.source = source;
        this.context = context;
        for (let i = 0, ii = behaviors.length; i < ii; ++i) {
          behaviors[i].bind(this);
        }
      }
      this.isBound = true;
    }
    /**
     * Unbinds a view's behaviors from its binding source.
     */
    unbind() {
      if (!this.isBound || this.source === null) {
        return;
      }
      this.evaluateUnbindables();
      this.source = null;
      this.context = this;
      this.isBound = false;
    }
    evaluateUnbindables() {
      const unbindables = this.unbindables;
      for (let i = 0, ii = unbindables.length; i < ii; ++i) {
        unbindables[i].unbind(this);
      }
      unbindables.length = 0;
    }
    /**
     * Efficiently disposes of a contiguous range of synthetic view instances.
     * @param views - A contiguous range of views to be disposed.
     */
    static disposeContiguousBatch(views) {
      if (views.length === 0) {
        return;
      }
      removeNodeSequence(views[0].firstChild, views[views.length - 1].lastChild);
      for (let i = 0, ii = views.length; i < ii; ++i) {
        views[i].unbind();
      }
    }
  };
  makeSerializationNoop(HTMLView);
  Observable.defineProperty(HTMLView.prototype, "index");
  Observable.defineProperty(HTMLView.prototype, "length");

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/templating/hydration-view.js
  var _a2;
  var HydrationStage = {
    unhydrated: "unhydrated",
    hydrating: "hydrating",
    hydrated: "hydrated"
  };
  var HydrationBindingError = class extends Error {
    constructor(message, factory, fragment, templateString, expected, received) {
      super(message);
      this.factory = factory;
      this.fragment = fragment;
      this.templateString = templateString;
      this.expected = expected;
      this.received = received;
    }
  };
  var HydrationView = class extends DefaultExecutionContext {
    get hydrationStage() {
      return this._hydrationStage;
    }
    get targets() {
      return this._targets;
    }
    get bindingViewBoundaries() {
      return this._bindingViewBoundaries;
    }
    constructor(firstChild, lastChild, sourceTemplate, hostBindingTarget) {
      super();
      this.firstChild = firstChild;
      this.lastChild = lastChild;
      this.sourceTemplate = sourceTemplate;
      this.hostBindingTarget = hostBindingTarget;
      this[_a2] = Hydratable;
      this.context = this;
      this.source = null;
      this.isBound = false;
      this.sourceLifetime = SourceLifetime.unknown;
      this.unbindables = [];
      this.fragment = null;
      this.behaviors = null;
      this._hydrationStage = HydrationStage.unhydrated;
      this._bindingViewBoundaries = {};
      this._targets = {};
      this.factories = sourceTemplate.compile().factories;
    }
    /**
     * no-op. Hydrated views are don't need to be moved from a documentFragment
     * to the target node.
     */
    insertBefore(node) {
      if (this.fragment === null) {
        return;
      }
      if (this.fragment.hasChildNodes()) {
        node.parentNode.insertBefore(this.fragment, node);
      } else {
        const end = this.lastChild;
        if (node.previousSibling === end)
          return;
        const parentNode = node.parentNode;
        let current = this.firstChild;
        let next2;
        while (current !== end) {
          next2 = current.nextSibling;
          parentNode.insertBefore(current, node);
          current = next2;
        }
        parentNode.insertBefore(end, node);
      }
    }
    /**
     * Appends the view to a node. In cases where this is called before the
     * view has been removed, the method will no-op.
     * @param node - the node to append the view to.
     */
    appendTo(node) {
      if (this.fragment !== null) {
        node.appendChild(this.fragment);
      }
    }
    remove() {
      const fragment = this.fragment || (this.fragment = document.createDocumentFragment());
      const end = this.lastChild;
      let current = this.firstChild;
      let next2;
      while (current !== end) {
        next2 = current.nextSibling;
        if (!next2) {
          throw new Error(`Unmatched first/last child inside "${end.getRootNode().host.nodeName}".`);
        }
        fragment.appendChild(current);
        current = next2;
      }
      fragment.appendChild(end);
    }
    bind(source, context = this) {
      if (this.source === source && this.context === context) {
        return;
      }
      if (this.hydrationStage !== HydrationStage.hydrated) {
        this._hydrationStage = HydrationStage.hydrating;
      }
      let behaviors = this.behaviors;
      if (behaviors === null) {
        this.source = source;
        this.context = context;
        try {
          const { targets, boundaries } = buildViewBindingTargets(this.firstChild, this.lastChild, this.factories);
          this._targets = targets;
          this._bindingViewBoundaries = boundaries;
        } catch (error) {
          if (error instanceof HydrationTargetElementError) {
            let templateString = this.sourceTemplate.html;
            if (typeof templateString !== "string") {
              templateString = templateString.innerHTML;
            }
            error.templateString = templateString;
          }
          throw error;
        }
        this.behaviors = behaviors = new Array(this.factories.length);
        const factories = this.factories;
        for (let i = 0, ii = factories.length; i < ii; ++i) {
          const factory = factories[i];
          if (factory.targetNodeId === "h" && this.hostBindingTarget) {
            targetFactory(factory, this.hostBindingTarget, this._targets);
          }
          if (factory.targetNodeId in this.targets) {
            const behavior = factory.createBehavior();
            behavior.bind(this);
            behaviors[i] = behavior;
          } else {
            let templateString = this.sourceTemplate.html;
            if (typeof templateString !== "string") {
              templateString = templateString.innerHTML;
            }
            const fragment = createRangeForNodes(this.firstChild, this.lastChild).cloneContents();
            const result = getHydrationDiagnostic().formatBindingMismatch(factory, this.firstChild, this.lastChild, getHostName(this.firstChild));
            throw new HydrationBindingError(result.message, factory, fragment, templateString, result.expected, result.received);
          }
        }
      } else {
        if (this.source !== null) {
          this.evaluateUnbindables();
        }
        this.isBound = false;
        this.source = source;
        this.context = context;
        for (let i = 0, ii = behaviors.length; i < ii; ++i) {
          behaviors[i].bind(this);
        }
      }
      this.isBound = true;
      this._hydrationStage = HydrationStage.hydrated;
    }
    unbind() {
      if (!this.isBound || this.source === null) {
        return;
      }
      this.evaluateUnbindables();
      this.source = null;
      this.context = this;
      this.isBound = false;
    }
    /**
     * Removes the view and unbinds its behaviors, disposing of DOM nodes afterward.
     * Once a view has been disposed, it cannot be inserted or bound again.
     */
    dispose() {
      removeNodeSequence(this.firstChild, this.lastChild);
      this.unbind();
    }
    onUnbind(behavior) {
      this.unbindables.push(behavior);
    }
    evaluateUnbindables() {
      const unbindables = this.unbindables;
      for (let i = 0, ii = unbindables.length; i < ii; ++i) {
        unbindables[i].unbind(this);
      }
      unbindables.length = 0;
    }
  };
  _a2 = Hydratable;
  makeSerializationNoop(HydrationView);

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/templating/html-binding-directive.js
  function isContentTemplate(value) {
    return value.create !== void 0;
  }
  function updateContentText(target, value) {
    if (target.nodeType !== 8) {
      target.textContent = value;
      return;
    }
    let text = target.$fastText;
    if (text !== void 0) {
      text.textContent = value;
    }
    if (value === "") {
      text === null || text === void 0 ? void 0 : text.remove();
    } else {
      if (text === void 0) {
        target.$fastText = text = document.createTextNode(value);
      }
      if (text.parentNode !== target.parentNode) {
        target.parentNode.insertBefore(text, target);
      }
    }
  }
  function updateContent(target, aspect, value, controller) {
    if (value === null || value === void 0) {
      value = "";
    }
    if (isContentTemplate(value)) {
      updateContentText(target, "");
      let view = target.$fastView;
      if (view === void 0) {
        if (isHydratable(controller) && isHydratable(value) && controller.bindingViewBoundaries[this.targetNodeId] !== void 0 && controller.hydrationStage !== HydrationStage.hydrated) {
          const viewNodes = controller.bindingViewBoundaries[this.targetNodeId];
          view = value.hydrate(viewNodes.first, viewNodes.last);
        } else {
          view = value.create();
        }
      } else {
        if (target.$fastTemplate !== value) {
          if (view.isComposed) {
            view.remove();
            view.unbind();
          }
          view = value.create();
        }
      }
      if (!view.isComposed) {
        view.isComposed = true;
        view.bind(controller.source, controller.context);
        view.insertBefore(target);
        target.$fastView = view;
        target.$fastTemplate = value;
      } else if (view.needsBindOnly) {
        view.needsBindOnly = false;
        view.bind(controller.source, controller.context);
      }
    } else {
      const view = target.$fastView;
      if (view !== void 0 && view.isComposed) {
        view.isComposed = false;
        view.remove();
        if (view.needsBindOnly) {
          view.needsBindOnly = false;
        } else {
          view.unbind();
        }
      }
      if (view === void 0 && isHydratable(controller) && controller.hydrationStage !== HydrationStage.hydrated) {
        const viewNodes = controller.bindingViewBoundaries[this.targetNodeId];
        if (viewNodes !== void 0) {
          if (target.nodeType === 8 && viewNodes.first === viewNodes.last && viewNodes.first.nodeType === 3) {
            target.$fastText = viewNodes.first;
          } else {
            removeNodeSequence(viewNodes.first, viewNodes.last);
          }
          delete controller.bindingViewBoundaries[this.targetNodeId];
        }
      }
      updateContentText(target, value);
    }
  }
  function updateTokenList(target, aspect, value) {
    var _a3;
    const lookup = `${this.id}-t`;
    const state = (_a3 = target[lookup]) !== null && _a3 !== void 0 ? _a3 : target[lookup] = { v: 0, cv: /* @__PURE__ */ Object.create(null) };
    const classVersions = state.cv;
    let version = state.v;
    const tokenList = target[aspect];
    if (value !== null && value !== void 0 && value.length) {
      const names = value.split(/\s+/);
      for (let i = 0, ii = names.length; i < ii; ++i) {
        const currentName = names[i];
        if (currentName === "") {
          continue;
        }
        classVersions[currentName] = version;
        tokenList.add(currentName);
      }
    }
    state.v = version + 1;
    if (version === 0) {
      return;
    }
    version -= 1;
    for (const name in classVersions) {
      if (classVersions[name] === version) {
        tokenList.remove(name);
      }
    }
  }
  var sinkLookup = {
    [DOMAspect.attribute]: DOM.setAttribute,
    [DOMAspect.booleanAttribute]: DOM.setBooleanAttribute,
    [DOMAspect.property]: (t, a, v) => t[a] = v,
    [DOMAspect.content]: updateContent,
    [DOMAspect.tokenList]: updateTokenList,
    [DOMAspect.event]: () => void 0
  };
  var HTMLBindingDirective = class {
    /**
     * Creates an instance of HTMLBindingDirective.
     * @param dataBinding - The binding configuration to apply.
     */
    constructor(dataBinding) {
      this.updateTarget = null;
      this.aspectType = DOMAspect.content;
      this.dataBinding = dataBinding;
    }
    /**
     * Creates HTML to be used within a template.
     * @param add - Can be used to add  behavior factories to a template.
     */
    createHTML(add) {
      return Markup.interpolation(add(this));
    }
    /**
     * Creates a behavior.
     */
    createBehavior() {
      var _a3;
      if (this.updateTarget === null) {
        const sink = sinkLookup[this.aspectType];
        const policy = (_a3 = this.dataBinding.policy) !== null && _a3 !== void 0 ? _a3 : this.policy;
        if (!sink) {
          throw FAST.error(Message.unsupportedBindingBehavior);
        }
        this.data = `${this.id}-d`;
        this.updateTarget = policy.protect(this.targetTagName, this.aspectType, this.targetAspect, sink);
      }
      return this;
    }
    /**
     * Attaches this binding to its target DOM node.
     * - For events: stores the controller reference on the target element and registers
     *   this directive as the EventListener via addEventListener. The directive's
     *   handleEvent() method will be called when the event fires.
     * - For content bindings: registers an unbind handler, then falls through to the
     *   default path.
     * - For all non-event bindings: creates (or reuses) an ExpressionObserver, evaluates
     *   the binding expression, and applies the result to the DOM via the updateTarget
     *   sink function. The observer will call handleChange() on future data changes.
     * @internal
     */
    bind(controller) {
      var _a3;
      const target = controller.targets[this.targetNodeId];
      switch (this.aspectType) {
        case DOMAspect.event:
          target[this.data] = controller;
          target.addEventListener(this.targetAspect, this, this.dataBinding.options);
          break;
        case DOMAspect.content:
          controller.onUnbind(this);
        // intentional fall through
        default: {
          const observer = (_a3 = target[this.data]) !== null && _a3 !== void 0 ? _a3 : target[this.data] = this.dataBinding.createObserver(this, this);
          observer.target = target;
          observer.controller = controller;
          const value = observer.bind(controller);
          if (controller._skipAttrUpdates && (this.aspectType === DOMAspect.attribute || this.aspectType === DOMAspect.booleanAttribute)) {
            break;
          }
          this.updateTarget(target, this.targetAspect, value, controller);
          break;
        }
      }
    }
    /** @internal */
    unbind(controller) {
      const target = controller.targets[this.targetNodeId];
      const view = target.$fastView;
      if (view !== void 0 && view.isComposed) {
        view.unbind();
        view.needsBindOnly = true;
      }
    }
    /**
     * Implements the EventListener interface. When a DOM event fires on the target
     * element, this method retrieves the ViewController stored on the element,
     * sets the event on the ExecutionContext so `c.event` is available to the
     * binding expression, and evaluates the expression. If the expression returns
     * anything other than `true`, the event's default action is prevented.
     * @internal
     */
    handleEvent(event) {
      const controller = event.currentTarget[this.data];
      if (controller.isBound) {
        ExecutionContext.setEvent(event);
        const result = this.dataBinding.evaluate(controller.source, controller.context);
        ExecutionContext.setEvent(null);
        if (result !== true) {
          event.preventDefault();
        }
      }
    }
    /**
     * Called by the ExpressionObserver when a tracked dependency changes.
     * Re-evaluates the binding expression via observer.bind() and pushes
     * the new value to the DOM through the updateTarget sink function.
     * This is the reactive update path that keeps the DOM in sync with data.
     *
     * Guards against stale notifications: when a view is unbound (e.g., after
     * a parent `when` directive tears down a child element), coupled-lifetime
     * observers may still hold active subscriptions. If a property change fires
     * on the source element while the view is inactive, this guard prevents
     * the binding expression from evaluating with a null source.
     * @internal
     */
    handleChange(binding, observer) {
      const controller = observer.controller;
      if (!controller.isBound) {
        return;
      }
      const target = observer.target;
      this.updateTarget(target, this.targetAspect, observer.bind(controller), controller);
    }
  };
  HTMLDirective.define(HTMLBindingDirective, { aspected: true });

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/templating/compiler.js
  var targetIdFrom = (parentId, nodeIndex) => `${parentId}.${nodeIndex}`;
  var descriptorCache = {};
  var next = {
    index: 0,
    node: null
  };
  function tryWarn(name) {
    if (!name.startsWith("fast-")) {
      FAST.warn(Message.hostBindingWithoutHost, { name });
    }
  }
  var warningHost = new Proxy(document.createElement("div"), {
    get(target, property) {
      tryWarn(property);
      const value = Reflect.get(target, property);
      return isFunction(value) ? value.bind(target) : value;
    },
    set(target, property, value) {
      tryWarn(property);
      return Reflect.set(target, property, value);
    }
  });
  var CompilationContext = class {
    constructor(fragment, directives, policy) {
      this.fragment = fragment;
      this.directives = directives;
      this.policy = policy;
      this.proto = null;
      this.nodeIds = /* @__PURE__ */ new Set();
      this.descriptors = {};
      this.factories = [];
    }
    addFactory(factory, parentId, nodeId, targetIndex, tagName) {
      var _a3, _b2;
      if (!this.nodeIds.has(nodeId)) {
        this.nodeIds.add(nodeId);
        this.addTargetDescriptor(parentId, nodeId, targetIndex);
      }
      factory.id = (_a3 = factory.id) !== null && _a3 !== void 0 ? _a3 : nextId();
      factory.targetNodeId = nodeId;
      factory.targetTagName = tagName;
      factory.policy = (_b2 = factory.policy) !== null && _b2 !== void 0 ? _b2 : this.policy;
      this.factories.push(factory);
    }
    freeze() {
      this.proto = Object.create(null, this.descriptors);
      return this;
    }
    /**
     * Registers a lazy getter on the targets prototype that resolves a DOM node
     * by navigating from its parent's childNodes at the given index. Getters are
     * chained: accessing targets["r.0.2"] first resolves targets["r.0"] (which
     * resolves targets["r"]), then returns childNodes[2]. Results are cached so
     * each node is resolved at most once per view instance.
     */
    addTargetDescriptor(parentId, targetId, targetIndex) {
      const descriptors = this.descriptors;
      if (targetId === "r" || // root
      targetId === "h" || // host
      descriptors[targetId]) {
        return;
      }
      if (!descriptors[parentId]) {
        const index = parentId.lastIndexOf(".");
        const grandparentId = parentId.substring(0, index);
        const childIndex = parseInt(parentId.substring(index + 1), 10);
        this.addTargetDescriptor(grandparentId, parentId, childIndex);
      }
      let descriptor = descriptorCache[targetId];
      if (!descriptor) {
        const field = `_${targetId}`;
        descriptorCache[targetId] = descriptor = {
          get() {
            var _a3;
            return (_a3 = this[field]) !== null && _a3 !== void 0 ? _a3 : this[field] = this[parentId].childNodes[targetIndex];
          }
        };
      }
      descriptors[targetId] = descriptor;
    }
    /**
     * Creates a new HTMLView by cloning the compiled DocumentFragment and building
     * a targets object. The targets prototype contains lazy getters that resolve
     * each binding's target DOM node via childNodes traversal. Accessing every
     * registered nodeId eagerly triggers the getter chain so all nodes are resolved
     * before behaviors are bound.
     */
    createView(hostBindingTarget) {
      const fragment = this.fragment.cloneNode(true);
      const targets = Object.create(this.proto);
      targets.r = fragment;
      targets.h = hostBindingTarget !== null && hostBindingTarget !== void 0 ? hostBindingTarget : warningHost;
      for (const id3 of this.nodeIds) {
        Reflect.get(targets, id3);
      }
      return new HTMLView(fragment, this.factories, targets);
    }
  };
  function compileAttributes(context, parentId, node, nodeId, nodeIndex, includeBasicValues = false) {
    const attributes = node.attributes;
    const directives = context.directives;
    for (let i = 0, ii = attributes.length; i < ii; ++i) {
      const attr2 = attributes[i];
      const attrValue = attr2.value;
      const parseResult = Parser.parse(attrValue, directives);
      let result = null;
      if (parseResult === null) {
        if (includeBasicValues) {
          result = new HTMLBindingDirective(oneTime(() => attrValue, context.policy));
          HTMLDirective.assignAspect(result, attr2.name);
        }
      } else {
        result = Compiler.aggregate(parseResult, context.policy);
      }
      if (result !== null) {
        node.removeAttributeNode(attr2);
        i--;
        ii--;
        context.addFactory(result, parentId, nodeId, nodeIndex, node.tagName);
      }
    }
  }
  function compileContent(context, node, parentId, nodeId, nodeIndex) {
    const parseResult = Parser.parse(node.textContent, context.directives);
    if (parseResult === null) {
      next.node = node.nextSibling;
      next.index = nodeIndex + 1;
      return next;
    }
    let currentNode;
    let lastNode = currentNode = node;
    for (let i = 0, ii = parseResult.length; i < ii; ++i) {
      const currentPart = parseResult[i];
      if (i !== 0) {
        nodeIndex++;
        nodeId = targetIdFrom(parentId, nodeIndex);
        currentNode = lastNode.parentNode.insertBefore(document.createTextNode(""), lastNode.nextSibling);
      }
      if (isString(currentPart)) {
        currentNode.textContent = currentPart;
      } else {
        HTMLDirective.assignAspect(currentPart);
        if (currentPart instanceof HTMLBindingDirective) {
          const anchor = document.createComment("");
          currentNode.parentNode.replaceChild(anchor, currentNode);
          currentNode = anchor;
        } else {
          currentNode.textContent = " ";
        }
        context.addFactory(currentPart, parentId, nodeId, nodeIndex, null);
      }
      lastNode = currentNode;
    }
    next.index = nodeIndex + 1;
    next.node = lastNode.nextSibling;
    return next;
  }
  function compileChildren(context, parent, parentId) {
    let nodeIndex = 0;
    let childNode = parent.firstChild;
    while (childNode) {
      const result = compileNode(context, parentId, childNode, nodeIndex);
      childNode = result.node;
      nodeIndex = result.index;
    }
  }
  function compileNode(context, parentId, node, nodeIndex) {
    const nodeId = targetIdFrom(parentId, nodeIndex);
    switch (node.nodeType) {
      case 1:
        compileAttributes(context, parentId, node, nodeId, nodeIndex);
        compileChildren(context, node, nodeId);
        break;
      case 3:
        return compileContent(context, node, parentId, nodeId, nodeIndex);
      case 8: {
        const parts = Parser.parse(node.data, context.directives);
        if (parts !== null) {
          context.addFactory(Compiler.aggregate(parts), parentId, nodeId, nodeIndex, null);
        }
        break;
      }
    }
    next.index = nodeIndex + 1;
    next.node = node.nextSibling;
    return next;
  }
  function isMarker(node, directives) {
    if (!node || node.nodeType !== 8 && node.nodeType !== 3) {
      return false;
    }
    const parts = Parser.parse(node.data, directives);
    return parts !== null && (node.nodeType === 8 || !isString(parts[0]));
  }
  var templateTag = "TEMPLATE";
  var Compiler = {
    /**
     * Compiles a template and associated directives into a compilation
     * result which can be used to create views.
     * @param html - The html string or template element to compile.
     * @param factories - The behavior factories referenced by the template.
     * @param policy - The security policy to compile the html with.
     * @remarks
     * The template that is provided for compilation is altered in-place
     * and cannot be compiled again. If the original template must be preserved,
     * it is recommended that you clone the original and pass the clone to this API.
     * @public
     */
    compile(html2, factories, policy = DOM.policy) {
      let template2;
      if (isString(html2)) {
        template2 = document.createElement(templateTag);
        template2.innerHTML = policy.createHTML(html2);
        const fec = template2.content.firstElementChild;
        if (fec !== null && fec.tagName === templateTag) {
          template2 = fec;
        }
      } else {
        template2 = html2;
      }
      if (!template2.content.firstChild && !template2.content.lastChild) {
        template2.content.appendChild(document.createComment(""));
      }
      const fragment = document.adoptNode(template2.content);
      const context = new CompilationContext(fragment, factories, policy);
      compileAttributes(
        context,
        "",
        template2,
        /* host */
        "h",
        0,
        true
      );
      if (
        // If the first node in a fragment is a marker, that means it's an unstable first node,
        // because something like a when, repeat, etc. could add nodes before the marker.
        // To mitigate this, we insert a stable first node. However, if we insert a node,
        // that will alter the result of the TreeWalker. So, we also need to offset the target index.
        isMarker(fragment.firstChild, factories) || // Or if there is only one node and a directive, it means the template's content
        // is *only* the directive. In that case, HTMLView.dispose() misses any nodes inserted by
        // the directive. Inserting a new node ensures proper disposal of nodes added by the directive.
        fragment.childNodes.length === 1 && Object.keys(factories).length > 0
      ) {
        fragment.insertBefore(document.createComment(""), fragment.firstChild);
      }
      compileChildren(
        context,
        fragment,
        /* root */
        "r"
      );
      next.node = null;
      return context.freeze();
    },
    /**
     * Sets the default compilation strategy that will be used by the ViewTemplate whenever
     * it needs to compile a view preprocessed with the html template function.
     * @param strategy - The compilation strategy to use when compiling templates.
     */
    setDefaultStrategy(strategy) {
      this.compile = strategy;
    },
    /**
     * Aggregates an array of strings and directives into a single directive.
     * @param parts - A heterogeneous array of static strings interspersed with
     * directives.
     * @param policy - The security policy to use with the aggregated bindings.
     * @returns A single inline directive that aggregates the behavior of all the parts.
     */
    aggregate(parts, policy = DOM.policy) {
      if (parts.length === 1) {
        return parts[0];
      }
      let sourceAspect;
      let isVolatile = false;
      let bindingPolicy = void 0;
      const partCount = parts.length;
      const finalParts = parts.map((x) => {
        if (isString(x)) {
          return () => x;
        }
        sourceAspect = x.sourceAspect || sourceAspect;
        isVolatile = isVolatile || x.dataBinding.isVolatile;
        bindingPolicy = bindingPolicy || x.dataBinding.policy;
        return x.dataBinding.evaluate;
      });
      const expression = (scope, context) => {
        let output = "";
        for (let i = 0; i < partCount; ++i) {
          output += finalParts[i](scope, context);
        }
        return output;
      };
      const directive = new HTMLBindingDirective(oneWay(expression, bindingPolicy !== null && bindingPolicy !== void 0 ? bindingPolicy : policy, isVolatile));
      HTMLDirective.assignAspect(directive, sourceAspect);
      return directive;
    }
  };

  // node_modules/.pnpm/@microsoft+fast-element@3.1.4/node_modules/@microsoft/fast-element/dist/esm/templating/template.js
  var lastAttributeNameRegex = (
    /* eslint-disable-next-line no-control-regex, max-len */
    /([ \x09\x0a\x0c\x0d])([^\0-\x1F\x7F-\x9F "'>=/]+)([ \x09\x0a\x0c\x0d]*=[ \x09\x0a\x0c\x0d]*(?:[^ \x09\x0a\x0c\x0d"'`<>=]*|"[^"]*|'[^']*))$/
  );
  var noFactories = /* @__PURE__ */ Object.create(null);
  var InlineTemplateDirective = class {
    /**
     * Creates an instance of InlineTemplateDirective.
     * @param template - The template to inline.
     */
    constructor(html2, factories = noFactories) {
      this.html = html2;
      this.factories = factories;
    }
    /**
     * Creates HTML to be used within a template.
     * @param add - Can be used to add  behavior factories to a template.
     */
    createHTML(add) {
      const factories = this.factories;
      for (const key in factories) {
        add(factories[key]);
      }
      return this.html;
    }
  };
  InlineTemplateDirective.empty = new InlineTemplateDirective("");
  HTMLDirective.define(InlineTemplateDirective);
  function createHTML2(value, prevString, add, definition = HTMLDirective.getForInstance(value)) {
    if (definition.aspected) {
      const match = lastAttributeNameRegex.exec(prevString);
      if (match !== null) {
        HTMLDirective.assignAspect(value, match[2]);
      }
    }
    return value.createHTML(add);
  }
  var ViewTemplate = class _ViewTemplate {
    /**
     * Creates an instance of ViewTemplate.
     * @param html - The html representing what this template will instantiate, including placeholders for directives.
     * @param factories - The directives that will be connected to placeholders in the html.
     * @param policy - The security policy to use when compiling this template.
     */
    constructor(html2, factories = {}, policy) {
      this.policy = policy;
      this.result = null;
      this.html = html2;
      this.factories = factories;
    }
    /**
     * @internal
     */
    compile() {
      if (this.result === null) {
        this.result = Compiler.compile(this.html, this.factories, this.policy);
      }
      return this.result;
    }
    /**
     * Returns a directive that can inline the template.
     */
    inline() {
      return new InlineTemplateDirective(isString(this.html) ? this.html : this.html.innerHTML, this.factories);
    }
    /**
     * Sets the DOMPolicy for this template.
     * @param policy - The policy to associated with this template.
     * @returns The modified template instance.
     * @remarks
     * The DOMPolicy can only be set once for a template and cannot be
     * set after the template is compiled.
     */
    withPolicy(policy) {
      if (this.result) {
        throw FAST.error(Message.cannotSetTemplatePolicyAfterCompilation);
      }
      if (this.policy) {
        throw FAST.error(Message.onlySetTemplatePolicyOnce);
      }
      this.policy = policy;
      return this;
    }
    /**
     * Creates an HTMLView from this template, binds it to the source, and then appends it to the host.
     * @param source - The data source to bind the template to.
     * @param host - The Element where the template will be rendered.
     * @param hostBindingTarget - An HTML element to target the host bindings at if different from the
     * host that the template is being attached to.
     */
    render(source, host, hostBindingTarget) {
      const view = this.create(hostBindingTarget);
      view.bind(source);
      view.appendTo(host);
      return view;
    }
    /**
     * Creates an HTMLView instance based on this template definition.
     * @param hostBindingTarget - The element that host behaviors will be bound to.
     */
    create(hostBindingTarget) {
      return this.compile().createView(hostBindingTarget);
    }
    /**
     * Processes the tagged template literal's static strings and interpolated values and
     * creates a ViewTemplate.
     *
     * For each interpolated value:
     * 1. Functions (binding expressions, e.g., `x => x.name`) → wrapped in a one-way HTMLBindingDirective
     * 2. Binding instances → wrapped in an HTMLBindingDirective
     * 3. HTMLDirective instances → used as-is
     * 4. Static values (strings, numbers) → wrapped in a one-time HTMLBindingDirective
     *
     * Each directive's createHTML() is called with an `add` callback that registers
     * the factory in the factories record under a unique ID and returns that ID.
     * The directive inserts a placeholder marker (e.g., `fast-abc123{0}fast-abc123`) into
     * the HTML string so the compiler can later find and associate it with the factory.
     *
     * Aspect detection happens here too: the `lastAttributeNameRegex` checks whether
     * the placeholder appears inside an attribute value, and if so, assignAspect()
     * sets the correct DOMAspect (attribute, property, event, etc.) based on the
     * attribute name prefix.
     *
     * @param strings - The static strings to create the template with.
     * @param values - The dynamic values to create the template with.
     * @param policy - The DOMPolicy to associated with the template.
     * @returns A ViewTemplate.
     * @remarks
     * This API should not be used directly under normal circumstances because constructing
     * a template in this way, if not done properly, can open up the application to XSS
     * attacks. When using this API, provide a strong DOMPolicy that can properly sanitize
     * and also be sure to manually sanitize all static strings particularly if they can
     * come from user input.
     */
    static create(strings, values, policy) {
      let html2 = "";
      const factories = /* @__PURE__ */ Object.create(null);
      const add = (factory) => {
        var _a3;
        const id3 = (_a3 = factory.id) !== null && _a3 !== void 0 ? _a3 : factory.id = nextId();
        factories[id3] = factory;
        return id3;
      };
      for (let i = 0, ii = strings.length - 1; i < ii; ++i) {
        const currentString = strings[i];
        let currentValue = values[i];
        let definition;
        html2 += currentString;
        if (isFunction(currentValue)) {
          currentValue = new HTMLBindingDirective(oneWay(currentValue));
        } else if (currentValue instanceof Binding) {
          currentValue = new HTMLBindingDirective(currentValue);
        } else if (!(definition = HTMLDirective.getForInstance(currentValue))) {
          const staticValue = currentValue;
          currentValue = new HTMLBindingDirective(oneTime(() => staticValue));
        }
        html2 += createHTML2(currentValue, currentString, add, definition);
      }
      return new _ViewTemplate(html2 + strings[strings.length - 1], factories, policy);
    }
  };
  makeSerializationNoop(ViewTemplate);
  var html = ((strings, ...values) => {
    if (Array.isArray(strings) && Array.isArray(strings.raw)) {
      return ViewTemplate.create(strings, values);
    }
    throw FAST.error(Message.directCallToHTMLTagNotAllowed);
  });
  html.partial = (html2) => {
    return new InlineTemplateDirective(html2);
  };

  // examples/fast/counter.js
  var template = html`<p>count: ${(x) => x.start}</p>`;
  var FastCounter = class extends FASTElement {
    constructor() {
      super(...arguments);
      __publicField(this, "start", 0);
    }
  };
  attr({ mode: "fromView", converter: { toView: (v) => v, fromView: (v) => Number(v) } })(FastCounter.prototype, "start");
  FastCounter.define({ name: "fast-counter", template });
})();
