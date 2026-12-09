package dev.mcsupermods.paper.scripts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collections;
import java.util.Enumeration;
import org.junit.jupiter.api.Test;

/**
 * Regular expressions work the way a server loads the host (ADR 0144 A6, B1096 PR3). A Paper server loads a plugin's
 * classes, Rhino among them, in the plugin's own class loader, while the thread's context class loader is not that
 * loader; Rhino looks its regular expressions up through the context class loader, so without
 * {@code ScriptRuntime.setRegExpProxy} in {@link MsmContextFactory#makeContext} {@code RegExp} is undefined and every
 * regular expression literal fails.
 *
 * <p>The test builds that arrangement: a class loader of its own over the compiled runtime classes and the staged Rhino
 * jar (what an exported plugin jar holds), behind a parent that hides the test class path's copies of both, and the
 * context class loader set to one that knows neither. Everything inside is reached by reflection.
 */
class HostUnderAPluginLoaderTest {
    private static final String SCRIPT = "var m = /a(b+)c/.exec('xabbbc');"
            + " [m[1], 'a-b-c'.replace(/-/g, '+'), String(new RegExp('^h.llo$', 'i').test('HELLO')), 'a1b22c'.split(/\\d+/).join('|'),"
            + " String('x'.match(/y/))].join(' ')";
    private static final String EXPECTED = "bbb a+b+c true a|b|c null";

    /** The test class path without Rhino and without the runtime's own classes, as a server is for a plugin. */
    private static final class Server extends ClassLoader {
        Server() {
            super("server", HostUnderAPluginLoaderTest.class.getClassLoader());
        }

        private static boolean thePlugins(String name) {
            return name.startsWith("org.mozilla.") || name.startsWith("dev.mcsupermods.paper.");
        }

        @Override
        protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
            if (thePlugins(name)) {
                throw new ClassNotFoundException(name);
            }
            return super.loadClass(name, resolve);
        }

        @Override
        public URL getResource(String name) {
            return name.startsWith("META-INF/services/org.mozilla.") ? null : super.getResource(name);
        }

        @Override
        public Enumeration<URL> getResources(String name) throws java.io.IOException {
            return name.startsWith("META-INF/services/org.mozilla.") ? Collections.emptyEnumeration() : super.getResources(name);
        }
    }

    private static URLClassLoader pluginLoader() throws Exception {
        Path classes = Path.of(System.getProperty("msm.main.classes"));
        Path rhino = Path.of(System.getProperty("msm.rhino.jar"));
        assertTrue(Files.isDirectory(classes), classes + " holds the compiled runtime");
        assertTrue(Files.isRegularFile(rhino), rhino + " is the staged Rhino jar");
        return new URLClassLoader("plugin", new URL[] {classes.toUri().toURL(), rhino.toUri().toURL()}, new Server());
    }

    /** Evaluates {@link #SCRIPT} in a fresh safe scope of a context made by {@code factory}, all inside {@code plugin}. */
    private static Object evaluate(ClassLoader plugin, Object factory) throws Exception {
        Class<?> contextFactory = plugin.loadClass("org.mozilla.javascript.ContextFactory");
        Class<?> action = plugin.loadClass("org.mozilla.javascript.ContextAction");
        Class<?> context = plugin.loadClass("org.mozilla.javascript.Context");
        Class<?> scriptable = plugin.loadClass("org.mozilla.javascript.Scriptable");
        Method init = context.getMethod("initSafeStandardObjects");
        Method evaluate = context.getMethod("evaluateString", scriptable, String.class, String.class, int.class, Object.class);
        Method string = context.getMethod("toString", Object.class);
        Object run = Proxy.newProxyInstance(plugin, new Class<?>[] {action}, (proxy, method, args) -> {
            if (!method.getName().equals("run")) {
                return method.getName().equals("hashCode") ? (Object) 0 : method.getName().equals("equals") ? (Object) (proxy == args[0])
                        : "evaluate";
            }
            try {
                Object scope = init.invoke(args[0]);
                return string.invoke(null, evaluate.invoke(args[0], scope, SCRIPT, "regexp.js", 1, null));
            } catch (InvocationTargetException e) {
                return "failed: " + e.getCause();
            }
        });
        return contextFactory.getMethod("call", action).invoke(factory, run);
    }

    @Test
    void aRegularExpressionWorksUnderAPluginLoader() throws Exception {
        Thread thread = Thread.currentThread();
        ClassLoader before = thread.getContextClassLoader();
        try (URLClassLoader plugin = pluginLoader()) {
            thread.setContextClassLoader(ClassLoader.getPlatformClassLoader());
            Class<?> factoryClass = plugin.loadClass("dev.mcsupermods.paper.scripts.MsmContextFactory");
            assertNotSame(MsmContextFactory.class, factoryClass, "the plugin loader has its own copy of the host");
            assertNotNull(plugin.findResource("org/mozilla/javascript/regexp/RegExpImpl.class"), "Rhino comes from the staged jar");
            Object factory = factoryClass.getConstructor(long.class).newInstance(MsmContextFactory.DEFAULT_BUDGET_MS);
            assertEquals(EXPECTED, evaluate(plugin, factory));

            // The control: Rhino's own factory in the same arrangement has no regular expressions. Should a later Rhino
            // find them by itself this line fails, and the proxy in makeContext can go.
            Object plain = plugin.loadClass("org.mozilla.javascript.ContextFactory").getConstructor().newInstance();
            String without = String.valueOf(evaluate(plugin, plain));
            assertTrue(without.startsWith("failed: "), "without the proxy a regular expression fails under a plugin loader, got: " + without);
        } finally {
            thread.setContextClassLoader(before);
        }
    }
}
